import { describe, expect, it } from "vitest";
import { createReminder, formatDueDate, localDateTimeValue, StorageDataIntegrityError, StorageWriteError, parseStoredArray, todayKey } from "./data";

describe("Easy Life data compatibility helpers", () => {
  it("creates reminders using the existing PWA field names and defaults", () => {
    const reminder = createReminder({
      task: "Pay electricity bill",
      notes: "Before the due date",
      time: "2026-12-20T09:30",
      priority: "high",
      repeat: "monthly",
      tags: "home,bills",
      assignee: "Me",
      project: "Household",
    });

    expect(reminder).toMatchObject({
      task: "Pay electricity bill",
      notes: "Before the due date",
      time: "2026-12-20T09:30",
      priority: "high",
      repeat: "monthly",
      tags: "home,bills",
      assignee: "Me",
      project: "Household",
      status: "pending",
      notified: false,
      pushSent: false,
      pinned: false,
      isDoc: false,
      image: null,
      audio: null,
      customRepeat: null,
      subtasks: [],
      preAlarm: 0,
    });
    expect(reminder.id).toEqual(expect.any(Number));
    expect(reminder.timeZone).toEqual(expect.any(String));
  });

  it("formats a local datetime value for datetime-local inputs", () => {
    const value = localDateTimeValue(new Date(2026, 11, 20, 9, 30));
    expect(value).toMatch(/^2026-12-20T09:30$/);
  });

  it("returns a local calendar date key", () => {
    expect(todayKey(new Date(2026, 11, 20, 12, 0))).toBe("2026-12-20");
  });

  it("handles invalid due dates without throwing", () => {
    expect(formatDueDate("not-a-date")).toBe("No date");
  });
});

describe("storage failure handling", () => {
  it("provides a safe, actionable error without exposing storage internals", () => {
    const error = new StorageWriteError("reminders", new Error("QuotaExceededError"));
    expect(error.name).toBe("StorageWriteError");
    expect(error.message).toContain("Unable to save reminders");
    expect(error.message).toContain("device storage");
  });
});

describe("legacy storage integrity", () => {
  it("reads existing reminder arrays without changing legacy fields", () => {
    const legacyRecord = { id: 7, task: "Old task", time: "2026-12-20T09:00", customField: { keep: true }, image: "data:image/png;base64,abc" };
    expect(parseStoredArray(JSON.stringify([legacyRecord]), "reminders")).toEqual([legacyRecord]);
  });

  it("returns an empty list only when the key does not yet exist", () => {
    expect(parseStoredArray(null, "reminders")).toEqual([]);
  });

  it("rejects malformed JSON instead of allowing an accidental overwrite", () => {
    expect(() => parseStoredArray("{broken", "reminders")).toThrow(StorageDataIntegrityError);
  });

  it("rejects an empty but existing value as corrupt", () => {
    expect(() => parseStoredArray("", "reminders")).toThrow(StorageDataIntegrityError);
  });

  it("rejects a non-array shape instead of silently normalizing it to empty", () => {
    expect(() => parseStoredArray('{"task":"keep me"}', "reminders")).toThrow(StorageDataIntegrityError);
  });

  it("rejects malformed record entries instead of passing them into the UI", () => {
    expect(() => parseStoredArray("[null]", "reminders")).toThrow(StorageDataIntegrityError);
    expect(() => parseStoredArray('[{"task":"missing id"}]', "reminders")).toThrow(StorageDataIntegrityError);
    expect(() => parseStoredArray('[{"id":true,"task":"bad id"}]', "reminders")).toThrow(StorageDataIntegrityError);
    expect(() => parseStoredArray('[[{"id":7}]]', "reminders")).toThrow(StorageDataIntegrityError);
  });
});
