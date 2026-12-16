import { GPS_RULES } from '@pact/shared';
import {
  getUnsyncedGpsPoints,
  markGpsPointsSynced,
} from '@/storage/gpsDatabase';
import { uploadGpsBatchApi } from '@/services/apiClient';

const syncLocks = new Map<string, Promise<number>>();

let activeAccessToken: string | null = null;

export function setSyncAccessToken(token: string | null): void {
  activeAccessToken = token;
}

/**
 * Drains unsynchronized GPS batches from local SQLite to the backend.
 * Safe against concurrent calls and network loss: unacknowledged samples
 * remain in SQLite with synced=0 for future retries.
 */
export async function syncSessionGpsPoints(
  sessionId: string,
  accessToken: string | null = activeAccessToken,
): Promise<number> {
  if (!accessToken) return 0;

  const existing = syncLocks.get(sessionId);
  if (existing) return existing;

  const promise = (async () => {
    let totalSynced = 0;

    let batch = await getUnsyncedGpsPoints(sessionId, GPS_RULES.MAX_BATCH_SIZE);
    while (batch.length > 0) {
      const res = await uploadGpsBatchApi(accessToken, sessionId, batch);
      const confirmed = new Set([
        ...res.acceptedSequenceNumbers,
        ...res.duplicateSequenceNumbers,
      ]);
      const sent = batch.map((point) => point.sequenceNumber);
      if (res.activitySessionId !== sessionId || !sent.every((seq) => confirmed.has(seq))) {
        throw new Error('GPS upload was not fully confirmed. Retry to sync the saved route.');
      }
      await markGpsPointsSynced(sessionId, sent);
      totalSynced += sent.length;
      batch = await getUnsyncedGpsPoints(sessionId, GPS_RULES.MAX_BATCH_SIZE);
    }

    return totalSynced;
  })().finally(() => {
    syncLocks.delete(sessionId);
  });

  syncLocks.set(sessionId, promise);
  return promise;
}

/** After location updates stop, wait for any current upload and drain the tail.
 * Never close a session while part of the route is still only on the device.
 */
export async function flushSessionGpsPoints(sessionId: string, accessToken: string) {
  await syncSessionGpsPoints(sessionId, accessToken);
  // A concurrent sync may have read an empty queue just before the last insert.
  if ((await getUnsyncedGpsPoints(sessionId, 1)).length) {
    await syncSessionGpsPoints(sessionId, accessToken);
  }
}
