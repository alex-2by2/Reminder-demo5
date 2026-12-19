import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { firestore } from "./firebase";

type SyncRecord = {
  id: string | number;
  updatedAt?: unknown;
  modifiedAt?: unknown;
  lastUpdated?: unknown;
  [key: string]: unknown;
};

type SyncArrays = { reminders: SyncRecord[]; habits: SyncRecord[] };
export type CloudSyncStatus = "connecting" | "syncing" | "synced" | "offline" | "error";

const CHANGE_EVENT = "easy-life:data-change";

function stableValue(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stableValue).join(",") + "]";
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return "{" + Object.keys(record).sort().map((key) => JSON.stringify(key) + ":" + stableValue(record[key])).join(",") + "}";
  }
  return JSON.stringify(value) ?? "undefined";
}

function recordTime(record: SyncRecord): number | null {
  const value = record.updatedAt ?? record.modifiedAt ?? record.lastUpdated;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function hash(value: string): string {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(36);
}

/**
 * Merge without silently discarding records. Distinct IDs are unioned.
 * When the same ID has divergent content, an explicit timestamp wins; if
 * neither record has a trustworthy timestamp, both versions are retained
 * with a deterministic ID for the local conflict copy.
 */
export function mergeRecords<T extends SyncRecord>(local: T[], remote: T[]): T[] {
  const result = new Map<string, T>();
  for (const record of remote) result.set(String(record.id), record);

  for (const localRecord of local) {
    const key = String(localRecord.id);
    const remoteRecord = result.get(key);
    if (!remoteRecord) {
      result.set(key, localRecord);
      continue;
    }
    if (stableValue(localRecord) === stableValue(remoteRecord)) continue;

    const localTime = recordTime(localRecord);
    const remoteTime = recordTime(remoteRecord);
    if (localTime !== null && remoteTime !== null && localTime !== remoteTime) {
      if (localTime > remoteTime) result.set(key, localRecord);
      continue;
    }
    if (localTime !== null && remoteTime === null) {
      result.set(key, localRecord);
      continue;
    }
    if (remoteTime !== null && localTime === null) continue;

    const fingerprint = hash(stableValue(localRecord));
    let conflictId = key + "__local_conflict_" + fingerprint;
    let suffix = 1;
    while (result.has(conflictId)) {
      conflictId = key + "__local_conflict_" + fingerprint + "_" + suffix;
      suffix += 1;
    }
    result.set(conflictId, {
      ...localRecord,
      id: conflictId,
      syncConflictOf: localRecord.id,
    } as T);
  }

  return Array.from(result.values());
}

function readLocalArrays(): SyncArrays {
  const parse = (key: string): SyncRecord[] => {
    const raw = localStorage.getItem(key);
    if (raw === null) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) throw new Error("Saved " + key + " data is not a list. It has not been changed.");
    return value as SyncRecord[];
  };
  return { reminders: parse("reminders"), habits: parse("habits") };
}

function writeLocalArrays(arrays: SyncArrays) {
  localStorage.setItem("reminders", JSON.stringify(arrays.reminders));
  localStorage.setItem("habits", JSON.stringify(arrays.habits));
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { key: "cloud-sync" } }));
}

function sameArrays(left: SyncArrays, right: SyncArrays): boolean {
  return stableValue(left.reminders) === stableValue(right.reminders)
    && stableValue(left.habits) === stableValue(right.habits);
}

export function startCloudSync(uid: string, onStatus: (status: CloudSyncStatus) => void): () => void {
  let active = true;
  let initialized = false;
  let applyingRemote = false;
  let latestRemote: SyncArrays = { reminders: [], habits: [] };
  let writeTimer: ReturnType<typeof setTimeout> | undefined;

  const setStatus = (status: CloudSyncStatus) => {
    if (active) onStatus(status);
  };

  const push = async (arrays: SyncArrays) => {
    if (!active || !initialized) return;
    if (!navigator.onLine) {
      setStatus("offline");
      return;
    }
    setStatus("syncing");
    try {
      // updateDoc changes only the two React-owned fields. All legacy profile
      // data and server-owned subscription entitlements remain untouched.
      await updateDoc(doc(firestore, "users", uid), {
        reminders: arrays.reminders,
        habits: arrays.habits,
      });
      setStatus("synced");
    } catch (error) {
      console.warn("Cloud sync failed; local data remains saved.", error);
      setStatus(navigator.onLine ? "error" : "offline");
    }
  };

  const queuePush = (arrays: SyncArrays) => {
    if (writeTimer) clearTimeout(writeTimer);
    writeTimer = setTimeout(() => { void push(arrays); }, 450);
  };

  const reconcile = () => {
    if (!active || !initialized || applyingRemote) return;
    try {
      const local = readLocalArrays();
      const merged: SyncArrays = {
        reminders: mergeRecords(local.reminders, latestRemote.reminders),
        habits: mergeRecords(local.habits, latestRemote.habits),
      };
      applyingRemote = true;
      try {
        if (!sameArrays(local, merged)) writeLocalArrays(merged);
      } finally {
        applyingRemote = false;
      }
      if (!sameArrays(merged, latestRemote)) queuePush(merged);
      else setStatus("synced");
    } catch (error) {
      console.warn("Cloud sync paused to protect unreadable local data.", error);
      setStatus("error");
    }
  };

  const unsubscribe = onSnapshot(doc(firestore, "users", uid), (snapshot) => {
    if (!active) return;
    if (snapshot.metadata.fromCache) {
      setStatus(navigator.onLine ? "connecting" : "offline");
      return;
    }
    if (!snapshot.exists()) {
      setStatus("error");
      return;
    }
    if (snapshot.metadata.hasPendingWrites) return;

    const data = snapshot.data();
    latestRemote = {
      reminders: Array.isArray(data.reminders) ? data.reminders as SyncRecord[] : [],
      habits: Array.isArray(data.habits) ? data.habits as SyncRecord[] : [],
    };
    initialized = true;
    reconcile();
  }, (error) => {
    console.warn("Realtime cloud sync listener failed.", error);
    setStatus(navigator.onLine ? "error" : "offline");
  });

  const onLocalChange = () => {
    if (!applyingRemote) reconcile();
  };
  const onOnline = () => {
    if (initialized) reconcile();
    else setStatus("connecting");
  };
  const onOffline = () => setStatus("offline");

  window.addEventListener(CHANGE_EVENT, onLocalChange);
  window.addEventListener("storage", onLocalChange);
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);

  setStatus(navigator.onLine ? "connecting" : "offline");

  return () => {
    active = false;
    unsubscribe();
    if (writeTimer) clearTimeout(writeTimer);
    window.removeEventListener(CHANGE_EVENT, onLocalChange);
    window.removeEventListener("storage", onLocalChange);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
  };
}
