type SyncRecord = {
  id: string | number;
  updatedAt?: unknown;
  modifiedAt?: unknown;
  lastUpdated?: unknown;
  [key: string]: unknown;
};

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
 * Do not trust a previous UID marker if the legacy profile ID now identifies
 * another account. If there is local data but no matching identity, pause sync.
 */
export function isLocalDataOwnedBy(
  uid: string,
  localOwnerUid: string | null,
  localUniqueId: string | null,
  remoteUniqueId: string | null,
  hasLocalData: boolean,
): boolean {
  // A known Firebase UID is the authoritative owner. A public profile ID is
  // not a secret and cannot verify unclaimed legacy data on its own.
  if (hasLocalData && localOwnerUid && localOwnerUid !== uid) return false;
  if (hasLocalData && !localOwnerUid) return false;
  if (localUniqueId && remoteUniqueId) {
    if (localUniqueId === remoteUniqueId) return true;
    return !hasLocalData;
  }
  if (localUniqueId && !remoteUniqueId && hasLocalData) return false;
  if (localOwnerUid === uid) return true;
  return !hasLocalData;
}

/** Preserve divergent records when timestamps cannot safely identify a winner. */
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

export function mergeDeletedIds(local: string[], remote: string[]): string[] {
  return Array.from(new Set([...remote, ...local]));
}

export function filterDeletedRecords<T extends SyncRecord>(records: T[], deletedIds: string[]): T[] {
  const deleted = new Set(deletedIds);
  return records.filter((record) => {
    if (deleted.has(String(record.id))) return false;
    const originalId = record.syncConflictOf;
    return typeof originalId !== "string" && typeof originalId !== "number"
      ? true
      : !deleted.has(String(originalId));
  });
}

export function stableSyncValue(value: unknown): string {
  return stableValue(value);
}
