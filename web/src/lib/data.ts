export type Priority = "low" | "medium" | "high";
export type Reminder = {
  id: number | string;
  task: string;
  notes?: string;
  time: string;
  repeat?: string;
  priority?: Priority | string;
  tags?: string;
  subtasks?: Array<{ text: string; done: boolean }>;
  status?: "pending" | "completed" | string;
  notified?: boolean;
  pushSent?: boolean;
  timeZone?: string;
  preAlarm?: number;
  assignee?: string;
  project?: string;
  [key: string]: unknown;
};
export type Habit = {
  id: number | string;
  name: string;
  streak?: number;
  maxStreak?: number;
  lastCheckIn?: string | null;
  history?: string[];
  [key: string]: unknown;
};

const REMINDERS_KEY = "reminders";
const HABITS_KEY = "habits";
const CHANGE_EVENT = "easy-life:data-change";

export class StorageDataIntegrityError extends Error {
  constructor(key: string) {
    super("Cannot safely update " + key + " because its saved data is unreadable. The original data has been left untouched.");
    this.name = "StorageDataIntegrityError";
  }
}

function isStoredRecord(value: unknown): value is { id: string | number } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const id = (value as { id?: unknown }).id;
  return typeof id === "string" || (typeof id === "number" && Number.isFinite(id));
}

export function parseStoredArray<T>(raw: string | null, key: string): T[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new StorageDataIntegrityError(key);
  }
  if (!Array.isArray(parsed) || !parsed.every(isStoredRecord)) {
    throw new StorageDataIntegrityError(key);
  }
  return parsed as T[];
}

export class StorageWriteError extends Error {
  constructor(key: string, cause: unknown) {
    super(`Unable to save ${key}. Check available device storage and try again.`, { cause });
    this.name = "StorageWriteError";
  }
}

function readArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return parseStoredArray<T>(raw, key);
  } catch (error) {
    console.warn(`Could not read stored list "${key}". The original value has not been changed.`, error);
    return [];
  }
}

const REMINDER_DELETES_KEY = "easy-life:deleted-reminders";
const HABIT_DELETES_KEY = "easy-life:deleted-habits";

function readDeletedIds(key: string): string[] {
  const raw = localStorage.getItem(key);
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new StorageDataIntegrityError(key);
  }
  if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === "string")) {
    throw new StorageDataIntegrityError(key);
  }
  return parsed;
}

function writeArray<T extends { id: number | string }>(key: string, value: T[]) {
  let previous: T[];
  let deletedIds: string[];
  const deletesKey = key === REMINDERS_KEY ? REMINDER_DELETES_KEY : HABIT_DELETES_KEY;
  try {
    previous = parseStoredArray<T>(localStorage.getItem(key), key);
    deletedIds = readDeletedIds(deletesKey);
  } catch (error) {
    if (error instanceof StorageDataIntegrityError) throw error;
    throw new StorageWriteError(key, error);
  }

  const nextIds = new Set(value.map((item) => String(item.id)));
  const removedIds = previous
    .filter((item) => !nextIds.has(String(item.id)))
    .map((item) => String(item.id));
  const retainedDeletes = deletedIds.filter((id) => !nextIds.has(id));
  const nextDeletedIds = Array.from(new Set([...retainedDeletes, ...removedIds]));
  const now = new Date().toISOString();
  const stamped = value.map((item) => {
    const old = previous.find((candidate) => String(candidate.id) === String(item.id));
    return old && JSON.stringify(old) === JSON.stringify(item)
      ? item
      : { ...item, updatedAt: now };
  });

  const oldArrayRaw = localStorage.getItem(key);
  const oldDeletesRaw = localStorage.getItem(deletesKey);
  try {
    localStorage.setItem(key, JSON.stringify(stamped));
    localStorage.setItem(deletesKey, JSON.stringify(nextDeletedIds));
  } catch (error) {
    try {
      if (oldArrayRaw === null) localStorage.removeItem(key);
      else localStorage.setItem(key, oldArrayRaw);
      if (oldDeletesRaw === null) localStorage.removeItem(deletesKey);
      else localStorage.setItem(deletesKey, oldDeletesRaw);
    } catch { /* retain the original storage exception */ }
    throw new StorageWriteError(key, error);
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { key } }));

  // Keep the old PWA bridge available during the staged migration.
  const legacyWindow = window as Window & { syncToCloud?: () => void };
  try {
    const result = legacyWindow.syncToCloud?.();
    if (result && typeof (result as Promise<unknown>).catch === "function") {
      void (result as Promise<unknown>).catch((error) => console.warn("Cloud sync will retry later.", error));
    }
  } catch (error) {
    console.warn("Cloud sync could not start; local data was saved.", error);
  }
}

export const getReminders = () => readArray<Reminder>(REMINDERS_KEY);
export const getHabits = () => readArray<Habit>(HABITS_KEY);
export const saveReminders = (items: Reminder[]) => writeArray(REMINDERS_KEY, items);
export const saveHabits = (items: Habit[]) => writeArray(HABITS_KEY, items);

export function subscribeToDataChanges(callback: () => void) {
  const onChange = () => callback();
  const onStorage = (event: StorageEvent) => {
    if (event.key === REMINDERS_KEY || event.key === HABITS_KEY) callback();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function localDateTimeValue(date = new Date()) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

export function formatDueDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "No date";
  return new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}

export function createReminder(input: {
  task: string;
  notes: string;
  time: string;
  priority: Priority;
  repeat: string;
  tags: string;
  assignee: string;
  project: string;
}): Reminder {
  return {
    id: Date.now(),
    ...input,
    image: null,
    audio: null,
    isDoc: false,
    pinned: false,
    customRepeat: null,
    subtasks: [],
    category: null,
    status: "pending",
    notified: false,
    pushSent: false,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
    preAlarm: 0,
  };
}

export function todayKey(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}
