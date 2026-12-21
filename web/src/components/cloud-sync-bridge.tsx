import { useEffect, useState } from "react";
import { firebaseAuth } from "../lib/firebase";
import { claimLocalDataForAccount, startCloudSync, type CloudSyncStatus } from "../lib/cloud-sync";

const labels: Record<CloudSyncStatus, string> = {
  connecting: "Connecting cloud sync…",
  syncing: "Saving to cloud…",
  synced: "All changes synced",
  offline: "Offline · changes saved on this device",
  error: "Sync paused · local data is safe",
  "account-mismatch": "Sync paused · verify this device's saved account",
  "ownership-unverified": "Sync paused · confirm this device's saved data",
};

export function CloudSyncBridge() {
  const [status, setStatus] = useState<CloudSyncStatus>("connecting");
  const [restartKey, setRestartKey] = useState(0);

  useEffect(() => {
    const user = firebaseAuth.currentUser;
    if (!user) return;
    return startCloudSync(user.uid, setStatus);
  }, [restartKey]);

  function confirmLocalDataOwnership() {
    const user = firebaseAuth.currentUser;
    if (!user || status !== "ownership-unverified") return;
    const confirmed = window.confirm(
      "This will sync reminders and habits currently saved on this device to " +
      (user.email || "your signed-in account") +
      ". Continue only if this local data belongs to you."
    );
    if (!confirmed) return;
    try {
      claimLocalDataForAccount(user.uid);
      setRestartKey((value) => value + 1);
    } catch {
      setStatus("error");
    }
  }

  return (
    <div
      className="fixed bottom-24 right-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[10px] font-medium muted shadow-lg"
      role="status"
      aria-live="polite"
    >
      <span>{labels[status]}</span>
      {status === "ownership-unverified" && (
        <button
          type="button"
          onClick={confirmLocalDataOwnership}
          className="rounded-full bg-[var(--accent)] px-3 py-2 text-[11px] font-bold text-white"
        >
          Confirm this device's data
        </button>
      )}
    </div>
  );
}
