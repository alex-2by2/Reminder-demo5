import { describe, expect, it } from "vitest";
import { createReminder, formatDueDate, localDateTimeValue, StorageWriteError, todayKey } from "./data";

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
