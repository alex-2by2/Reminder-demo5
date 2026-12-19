import { describe, expect, it } from "vitest";
import { isLocalDataOwnedBy, mergeRecords } from "./cloud-sync-merge";

type RecordItem = { id: string | number; value: string; updatedAt?: string; [key: string]: unknown };

describe("local-first cloud record merging", () => {
  it("unions records with different IDs", () => {
    const result = mergeRecords<RecordItem>(
      [{ id: 1, value: "local" }],
      [{ id: 2, value: "cloud" }],
    );
    expect(result).toHaveLength(2);
    expect(result.map((item) => item.id)).toEqual([2, 1]);
  });

  it("does not duplicate identical records", () => {
    const item = { id: "same", value: "unchanged" };
    expect(mergeRecords<RecordItem>([item], [item])).toEqual([item]);
  });

  it("keeps both divergent versions when neither has a timestamp", () => {
    const result = mergeRecords<RecordItem>(
      [{ id: "task-1", value: "local edit" }],
      [{ id: "task-1", value: "cloud edit" }],
    );
    expect(result).toHaveLength(2);
    expect(result.some((item) => item.id === "task-1" && item.value === "cloud edit")).toBe(true);
    expect(result.some((item) => String(item.id).includes("__local_conflict_") && item.value === "local edit")).toBe(true);
  });

  it("chooses the newest version when both have valid update timestamps", () => {
    const result = mergeRecords<RecordItem>(
      [{ id: 7, value: "new local", updatedAt: "2026-12-19T08:00:00.000Z" }],
      [{ id: 7, value: "old cloud", updatedAt: "2026-12-18T08:00:00.000Z" }],
    );
    expect(result).toEqual([{ id: 7, value: "new local", updatedAt: "2026-12-19T08:00:00.000Z" }]);
  });
});

describe("local account ownership guard", () => {
  it("accepts a matching legacy profile ID", () => {
    expect(isLocalDataOwnedBy("uid-a", "uid-old", "profile-a", "profile-a", true)).toBe(true);
  });

  it("rejects local data whose profile ID belongs to another account", () => {
    expect(isLocalDataOwnedBy("uid-a", "uid-a", "profile-b", "profile-a", true)).toBe(false);
  });

  it("rejects unclaimed local data when its account cannot be verified", () => {
    expect(isLocalDataOwnedBy("uid-a", null, null, "profile-a", true)).toBe(false);
  });

  it("allows an empty local cache to adopt the signed-in account", () => {
    expect(isLocalDataOwnedBy("uid-a", null, null, "profile-a", false)).toBe(true);
  });

  it("allows an empty cache to replace a stale profile marker", () => {
    expect(isLocalDataOwnedBy("uid-a", "uid-old", "profile-old", "profile-a", false)).toBe(true);
  });
});
