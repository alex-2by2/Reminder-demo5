import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { firestore } from "./firebase";
import {
  filterDeletedRecords,
  isLocalDataOwnedBy,
  mergeDeletedIds,
  mergeRecords,
  stableSyncValue,
} from "./cloud-sync-merge";

type SyncRecord = { id: string | number; [key: string]: unknown };
type SyncArrays = {
  reminders: SyncRecord[];
  habits: SyncRecord[];
  reminderDeletes: string[];
  habitDeletes: string[];
};
export type CloudSyncStatus = "connecting" | "syncing" | "synced" | "offline" | "error" | "account-mismatch" | "ownership-unverified";

const CHANGE_EVENT = "easy-life:data-change";
const LOCAL_OWNER_KEY = "easy-life:cloud-sync-owner";

function readLocalArrays(): SyncArrays {
  const parseRecords = (key: string): SyncRecord[] => {
    const raw = localStorage.getItem(key);
    if (raw === null) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || !value.every((item) => item && typeof item === "object" && (typeof item.id === "string" || typeof item.id === "number"))) {
      throw new Error("Saved " + key + " data is not a valid record list. It has not been changed.");
    }
    return value as SyncRecord[];
  };
  const parseDeletes = (key: string): string[] => {
    const raw = localStorage.getItem(key);
    if (raw === null) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
      throw new Error("Saved " + key + " deletion data is invalid. It has not been changed.");
    }
    return value;
  };
  return {
    reminders: parseRecords("reminders"),
    habits: parseRecords("habits"),
    reminderDeletes: parseDeletes("easy-life:deleted-reminders"),
    habitDeletes: parseDeletes("easy-life:deleted-habits"),
  };
}

export function claimLocalDataForAccount(uid: string): void {
  if (!uid.trim()) throw new Error("A signed-in account is required to claim local data.");
  // Validate all local records before changing the ownership marker.
  readLocalArrays();
  localStorage.setItem(LOCAL_OWNER_KEY, uid);
}

function writeLocalArrays(arrays: SyncArrays) {
  const entries: Array<[string, string]> = [
    ["reminders", JSON.stringify(arrays.reminders)],
    ["habits", JSON.stringify(arrays.habits)],
    ["easy-life:deleted-reminders", JSON.stringify(arrays.reminderDeletes)],
    ["easy-life:deleted-habits", JSON.stringify(arrays.habitDeletes)],
  ];
  const previous = entries.map(([key]) => [key, localStorage.getItem(key)] as const);
  try {
    for (const [key, value] of entries) localStorage.setItem(key, value);
  } catch (error) {
    try {
      for (const [key, value] of previous) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
    } catch { /* retain the original storage exception */ }
    throw error;
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { key: "cloud-sync" } }));
}

function sameArrays(left: SyncArrays, right: SyncArrays): boolean {
  return stableSyncValue(left.reminders) === stableSyncValue(right.reminders)
    && stableSyncValue(left.habits) === stableSyncValue(right.habits)
    && stableSyncValue(left.reminderDeletes) === stableSyncValue(right.reminderDeletes)
    && stableSyncValue(left.habitDeletes) === stableSyncValue(right.habitDeletes);
}

function removeUndefined(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => item === undefined ? null : removeUndefined(item));
  if (value && typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return value;
    const result = Object.create(null) as Record<string, unknown>;
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item !== undefined) result[key] = removeUndefined(item);
    }
    return result;
  }
  return value;
}

function readRemoteRecords(value: unknown, field: string): SyncRecord[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((item) => item && typeof item === "object" && !Array.isArray(item) && (typeof item.id === "string" || typeof item.id === "number"))) {
    throw new Error("Cloud " + field + " data is invalid. Sync has been paused.");
  }
  return value as SyncRecord[];
}

function readRemoteDeletes(value: unknown, field: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new Error("Cloud " + field + " data is invalid. Sync has been paused.");
  }
  return value;
}

export function startCloudSync(uid: string, onStatus: (status: CloudSyncStatus) => void): () => void {
  let active = true;
  let initialized = false;
  let syncGeneration = 0;
  let applyingRemote = false;
  let latestRemote: SyncArrays = { reminders: [], habits: [], reminderDeletes: [], habitDeletes: [] };
  let writeTimer: ReturnType<typeof setTimeout> | undefined;

  const setStatus = (status: CloudSyncStatus) => {
    if (active) onStatus(status);
  };

  const pauseSync = (status: CloudSyncStatus) => {
    initialized = false;
    syncGeneration += 1;
    if (writeTimer) clearTimeout(writeTimer);
    writeTimer = undefined;
    setStatus(status);
  };

  const push = async (arrays: SyncArrays) => {
    if (!active || !initialized) return;
    if (!navigator.onLine) {
      setStatus("offline");
      return;
    }
    const generation = syncGeneration;
    setStatus("syncing");
    try {
      // Only React-owned fields are written; all other profile data and
      // server-owned subscription entitlements remain untouched.
      await updateDoc(doc(firestore, "users", uid), {
        reminders: removeUndefined(arrays.reminders),
        habits: removeUndefined(arrays.habits),
        reminderDeletes: arrays.reminderDeletes,
        habitDeletes: arrays.habitDeletes,
      });
      if (generation === syncGeneration) setStatus("synced");
    } catch (error) {
      console.warn("Cloud sync failed; local data remains saved.", error);
      if (generation === syncGeneration) setStatus(navigator.onLine ? "error" : "offline");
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
      const reminderDeletes = mergeDeletedIds(local.reminderDeletes, latestRemote.reminderDeletes);
      const habitDeletes = mergeDeletedIds(local.habitDeletes, latestRemote.habitDeletes);
      const merged: SyncArrays = {
        reminders: filterDeletedRecords(mergeRecords(local.reminders, latestRemote.reminders), reminderDeletes),
        habits: filterDeletedRecords(mergeRecords(local.habits, latestRemote.habits), habitDeletes),
        reminderDeletes,
        habitDeletes,
      };
      applyingRemote = true;
      try {
        if (!sameArrays(local, merged)) writeLocalArrays(merged);
      } finally {
        applyingRemote = false;
      }
      if (!sameArrays(merged, latestRemote)) queuePush(merged);
      else {
        if (writeTimer) clearTimeout(writeTimer);
        writeTimer = undefined;
        setStatus("synced");
      }
    } catch (error) {
      console.warn("Cloud sync paused to protect local data.", error);
      pauseSync("error");
    }
  };

  const unsubscribe = onSnapshot(doc(firestore, "users", uid), { includeMetadataChanges: true }, (snapshot) => {
    if (!active) return;
    if (snapshot.metadata.fromCache) {
      pauseSync(navigator.onLine ? "connecting" : "offline");
      return;
    }
    if (!snapshot.exists()) {
      pauseSync("error");
      return;
    }
    if (snapshot.metadata.hasPendingWrites) return;

    const data = snapshot.data();
    let local: SyncArrays;
    try {
      local = readLocalArrays();
    } catch (error) {
      console.warn("Cloud sync paused to protect unreadable local data.", error);
      pauseSync("error");
      return;
    }

    const localUniqueId = localStorage.getItem("uniqueId");
    const remoteUniqueId = typeof data.uniqueId === "string" ? data.uniqueId : null;
    const hasLocalData = local.reminders.length > 0 || local.habits.length > 0
      || local.reminderDeletes.length > 0 || local.habitDeletes.length > 0;
    const localOwnerUid = localStorage.getItem(LOCAL_OWNER_KEY);
    if (!isLocalDataOwnedBy(
      uid,
      localOwnerUid,
      localUniqueId,
      remoteUniqueId,
      hasLocalData,
    )) {
      const legacyIdentityMatches = !localOwnerUid && !!localUniqueId && !!remoteUniqueId
        && localUniqueId === remoteUniqueId;
      pauseSync(legacyIdentityMatches ? "ownership-unverified" : "account-mismatch");
      return;
    }

    try {
      const remote: SyncArrays = {
        reminders: readRemoteRecords(data.reminders, "reminders"),
        habits: readRemoteRecords(data.habits, "habits"),
        reminderDeletes: readRemoteDeletes(data.reminderDeletes, "reminderDeletes"),
        habitDeletes: readRemoteDeletes(data.habitDeletes, "habitDeletes"),
      };
      localStorage.setItem(LOCAL_OWNER_KEY, uid);
      if (remoteUniqueId && (!localUniqueId || !hasLocalData)) {
        localStorage.setItem("uniqueId", remoteUniqueId);
      }
      latestRemote = remote;
      initialized = true;
      reconcile();
    } catch (error) {
      console.warn("Cloud sync paused because account metadata or cloud data could not be verified.", error);
      pauseSync("error");
    }
  }, (error) => {
    console.warn("Realtime cloud sync listener failed.", error);
    pauseSync(navigator.onLine ? "error" : "offline");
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
