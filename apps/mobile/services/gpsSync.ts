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

    while (true) {
      const batch = await getUnsyncedGpsPoints(
        sessionId,
        GPS_RULES.MAX_BATCH_SIZE,
      );
      if (batch.length === 0) break;

      const res = await uploadGpsBatchApi(accessToken, sessionId, batch);
      const confirmedSeqs = [
        ...res.acceptedSequenceNumbers,
        ...res.duplicateSequenceNumbers,
      ];

      await markGpsPointsSynced(sessionId, confirmedSeqs);
      totalSynced += confirmedSeqs.length;

      if (batch.length < GPS_RULES.MAX_BATCH_SIZE) break;
    }

    return totalSynced;
  })().finally(() => {
    syncLocks.delete(sessionId);
  });

  syncLocks.set(sessionId, promise);
  return promise;
}
