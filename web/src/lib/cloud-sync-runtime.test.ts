import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const firebase = vi.hoisted(() => ({
  onSnapshot: vi.fn(),
  updateDoc: vi.fn(),
}));
vi.mock("firebase/firestore", () => ({
  doc: vi.fn(() => ({})),
  onSnapshot: firebase.onSnapshot,
  updateDoc: firebase.updateDoc,
}));
vi.mock("./firebase", () => ({ firestore: {} }));

import { startCloudSync } from "./cloud-sync";

type SnapshotCallback = (snapshot: {
  metadata: { fromCache: boolean; hasPendingWrites: boolean };
  exists: () => boolean;
  data: () => Record<string, unknown>;
}) => void;

describe("cloud sync data protection", () => {
  let receive: SnapshotCallback;
  let store: Map<string, string>;
  let statuses: string[];
  let stop: () => void;

  const snapshot = (data: Record<string, unknown>, fromCache = false) => receive({
    metadata: { fromCache, hasPendingWrites: false },
    exists: () => true,
    data: () => data,
  });

  beforeEach(() => {
    vi.useFakeTimers();
    store = new Map();
    statuses = [];
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("navigator", { onLine: true });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    firebase.updateDoc.mockReset().mockResolvedValue(undefined);
    firebase.onSnapshot.mockReset().mockImplementation((_ref, _options, callback) => {
      receive = callback;
      return () => {};
    });
    stop = startCloudSync("user-a", (status) => statuses.push(status));
  });

  afterEach(() => {
    stop();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([
    ["reminders", { broken: true }],
    ["habits", null],
    ["reminders", [{ task: "missing id" }]],
    ["habits", [null]],
  ])("pauses without overwriting invalid cloud %s", async (field, invalid) => {
    snapshot({ [field]: invalid });
    await vi.runAllTimersAsync();
    expect(statuses.at(-1)).toBe("error");
    expect(firebase.updateDoc).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
  });


  it("serializes untrusted object keys without mutating object prototypes", async () => {
    store.set("easy-life:cloud-sync-owner", "user-a");
    store.set("reminders", JSON.stringify([JSON.parse('{"id":1,"__proto__":{"polluted":true}}')]));
    snapshot({});
    await vi.advanceTimersByTimeAsync(450);
    const written = firebase.updateDoc.mock.calls[0][1].reminders[0] as Record<string, unknown>;
    expect(Object.getPrototypeOf(written)).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(written, "__proto__")).toBe(true);
  });

  it("cancels a queued write when a later snapshot is invalid, and resumes on valid data", async () => {
    store.set("easy-life:cloud-sync-owner", "user-a");
    store.set("reminders", JSON.stringify([{ id: 1, task: "keep" }]));
    snapshot({}); // Missing fields are valid for older profiles.
    snapshot({ reminders: "corrupt" });
    window.dispatchEvent(new Event("easy-life:data-change"));
    await vi.runAllTimersAsync();
    expect(statuses.at(-1)).toBe("error");
    expect(firebase.updateDoc).not.toHaveBeenCalled();
    expect(JSON.parse(store.get("reminders")!)).toEqual([{ id: 1, task: "keep" }]);

    snapshot({});
    await vi.runAllTimersAsync();
    expect(firebase.updateDoc).toHaveBeenCalledOnce();
    expect(statuses.at(-1)).toBe("synced");
  });

  it("drops a queued write when the cloud already contains newer merged data", async () => {
    store.set("easy-life:cloud-sync-owner", "user-a");
    const local = { id: 1, task: "keep" };
    const remote = { id: 2, task: "new cloud item" };
    store.set("reminders", JSON.stringify([local]));
    snapshot({});
    snapshot({ reminders: [local, remote] });
    await vi.runAllTimersAsync();
    expect(firebase.updateDoc).not.toHaveBeenCalled();
    expect(JSON.parse(store.get("reminders")!)).toEqual([local, remote]);
    expect(statuses.at(-1)).toBe("synced");
  });

  it("waits for server metadata before resuming from a cached snapshot", async () => {
    store.set("easy-life:cloud-sync-owner", "user-a");
    store.set("reminders", JSON.stringify([{ id: 1, task: "keep" }]));
    expect(firebase.onSnapshot.mock.calls[0][1]).toEqual({ includeMetadataChanges: true });
    snapshot({}, true);
    await vi.runAllTimersAsync();
    expect(firebase.updateDoc).not.toHaveBeenCalled();
    snapshot({});
    await vi.runAllTimersAsync();
    expect(firebase.updateDoc).toHaveBeenCalledOnce();
  });

  it("does not report a pending write as synced after sync is paused", async () => {
    let finishWrite!: () => void;
    firebase.updateDoc.mockReturnValue(new Promise<void>((resolve) => { finishWrite = resolve; }));
    store.set("easy-life:cloud-sync-owner", "user-a");
    store.set("reminders", JSON.stringify([{ id: 1, task: "keep" }]));
    snapshot({});
    await vi.advanceTimersByTimeAsync(450);
    snapshot({ reminders: "corrupt" });
    finishWrite();
    await Promise.resolve();
    expect(statuses.at(-1)).toBe("error");
  });

  it("cancels a queued write if account ownership changes", async () => {
    store.set("uniqueId", "profile-a");
    store.set("reminders", JSON.stringify([{ id: 1, task: "keep" }]));
    snapshot({ uniqueId: "profile-a" });
    snapshot({ uniqueId: "profile-b" });
    window.dispatchEvent(new Event("easy-life:data-change"));
    await vi.runAllTimersAsync();
    expect(statuses.at(-1)).toBe("account-mismatch");
    expect(firebase.updateDoc).not.toHaveBeenCalled();
  });
});
