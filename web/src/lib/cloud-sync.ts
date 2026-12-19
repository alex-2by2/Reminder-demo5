import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { firestore } from "./firebase";
import { isLocalDataOwnedBy, mergeRecords, stableSyncValue } from "./cloud-sync-merge";

type SyncRecord = { id: string | number; [key: string]: unknown };
type SyncArrays = { reminders: SyncRecord[]; habits: SyncRecord[] };
export type CloudSyncStatus = "connecting" | "syncing" | "synced" | "offline" | "error" | "account-mismatch";

const CHANGE_EVENT = "easy-life:data-change";
const LOCAL_OWNER_KEY = "easy-life:cloud-sync-owner";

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
  const oldReminders = localStorage.getItem("reminders");
  const oldHabits = localStorage.getItem("habits");
  try {
    localStorage.setItem("reminders", JSON.stringify(arrays.reminders));
    localStorage.setItem("habits", JSON.stringify(arrays.habits));
  } catch (error) {
    try {
      if (oldReminders === null) localStorage.removeItem("reminders");
      else localStorage.setItem("reminders", oldReminders);
      if (oldHabits === null) localStorage.removeItem("habits");
      else localStorage.setItem("habits", oldHabits);
    } catch { /* retain the original storage exception */ }
    throw error;
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { key: "cloud-sync" } }));
}

function sameArrays(left: SyncArrays, right: SyncArrays): boolean {
  return stableSyncValue(left.reminders) === stableSyncValue(right.reminders)
    && stableSyncValue(left.habits) === stableSyncValue(right.habits);
}

function removeUndefined(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => item === undefined ? null : removeUndefined(item));
  if (value && typeof value === "object") {
    if (value instanceof Date) return value;
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item !== undefined) result[key] = removeUndefined(item);
    }
    return result;
  }
  return value;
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
      await updateDoc(doc(firestore, "users", uid), {
        reminders: removeUndefined(arrays.reminders),
        habits: removeUndefined(arrays.habits),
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
    let local: SyncArrays;
    try {
      local = readLocalArrays();
    } catch (error) {
      console.warn("Cloud sync paused to protect unreadable local data.", error);
      setStatus("error");
      return;
    }

    const localUniqueId = localStorage.getItem("uniqueId");
    const remoteUniqueId = typeof data.uniqueId === "string" ? data.uniqueId : null;
    const hasLocalData = local.reminders.length > 0 || local.habits.length > 0;
    if (!isLocalDataOwnedBy(
      uid,
      localStorage.getItem(LOCAL_OWNER_KEY),
      localUniqueId,
      remoteUniqueId,
      hasLocalData,
    )) {
      // Local storage is shared by apps and may still contain another
      // account's records. Never upload or overwrite it without a match.
      setStatus("account-mismatch");
      return;
    }

    localStorage.setItem(LOCAL_OWNER_KEY, uid);
    if (remoteUniqueId && (!localUniqueId || !hasLocalData)) {
      localStorage.setItem("uniqueId", remoteUniqueId);
    }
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
