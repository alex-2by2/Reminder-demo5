import { useEffect, useState } from "react";
import { firebaseAuth } from "../lib/firebase";
import { startCloudSync, type CloudSyncStatus } from "../lib/cloud-sync";

const labels: Record<CloudSyncStatus, string> = {
  connecting: "Connecting cloud sync…",
  syncing: "Saving to cloud…",
  synced: "All changes synced",
  offline: "Offline · changes saved on this device",
  error: "Sync paused · local data is safe",
  "account-mismatch": "Sync paused · verify this device's saved account",
};

export function CloudSyncBridge() {
  const [status, setStatus] = useState<CloudSyncStatus>("connecting");

  useEffect(() => {
    const user = firebaseAuth.currentUser;
    if (!user) return;
    return startCloudSync(user.uid, setStatus);
  }, []);

  return (
    <span
      className="fixed bottom-24 right-4 z-50 max-w-[calc(100vw-2rem)] rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[10px] font-medium muted shadow-lg"
      role="status"
      aria-live="polite"
    >
      {labels[status]}
    </span>
  );
}
