import { useCallback, useEffect, useState } from 'react';
import { GPS_RULES, type GpsSampleInput } from '@pact/shared';
import {
  getLocalActiveSession,
  getLocalSessionStats,
  getUnsyncedGpsPoints,
  markGpsPointsSynced,
  saveLocalActiveSession,
  updateLocalSessionStatus,
  type LocalActiveSession,
} from '@/storage/gpsDatabase';
import {
  finishActivityApi,
  startActivityApi,
  type FinishActivityResponse,
} from '@/services/apiClient';
import {
  checkTrackingPermissions,
  requestTrackingPermissions,
  startBackgroundGpsTracking,
  stopBackgroundGpsTracking,
  type LocationPermissionStatus,
} from '@/services/backgroundLocation';
import {
  setSyncAccessToken,
  syncSessionGpsPoints,
} from '@/services/gpsSync';

export function useActiveTracking(accessToken: string | null) {
  const [session, setSession] = useState<LocalActiveSession | null>(null);
  const [points, setPoints] = useState<GpsSampleInput[]>([]);
  const [unsyncedCount, setUnsyncedCount] = useState(0);
  const [permissions, setPermissions] = useState<LocationPermissionStatus | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSyncAccessToken(accessToken);
  }, [accessToken]);

  const refreshLocalState = useCallback(async () => {
    const active = await getLocalActiveSession();
    setSession(active);
    if (active) {
      const stats = await getLocalSessionStats(active.sessionId);
      setPoints(stats.points);
      setUnsyncedCount(stats.unsyncedCount);
    } else {
      setPoints([]);
      setUnsyncedCount(0);
    }
  }, []);

  // Recover active session and permission state on mount
  useEffect(() => {
    void refreshLocalState();
    void checkTrackingPermissions().then(setPermissions);
  }, [refreshLocalState]);

  // Periodic SQLite stats refresh + batch sync when a session is active
  useEffect(() => {
    if (!session || session.status !== 'in_progress') return;

    const timer = setInterval(() => {
      void (async () => {
        try {
          await syncSessionGpsPoints(session.sessionId, accessToken);
        } catch {
          // Offline — samples remain buffered in SQLite
        }
        await refreshLocalState();
      })();
    }, GPS_RULES.SYNC_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [session, accessToken, refreshLocalState]);

  const beginSession = useCallback(
    async (commitmentId: string) => {
      if (!accessToken) {
        setError('Please sign in before starting a run.');
        return;
      }
      setError(null);

      const permStatus = await requestTrackingPermissions();
      setPermissions(permStatus);

      if (!permStatus.servicesEnabled) {
        setError('Please enable device Location Services (GPS) to start your run.');
        return;
      }
      if (!permStatus.foregroundGranted) {
        setError('Location permission is required to verify your run.');
        return;
      }

      const started = await startActivityApi(accessToken, commitmentId);
      const localSession: LocalActiveSession = {
        sessionId: started.activitySession.id,
        commitmentId: started.commitment.id,
        startedAt: started.activitySession.startedAt,
        plannedDurationSeconds: started.commitment.plannedDurationSeconds,
        nextSequenceNumber: started.nextSequenceNumber,
        status: 'in_progress',
      };

      await saveLocalActiveSession(localSession);
      await startBackgroundGpsTracking();
      await refreshLocalState();
    },
    [accessToken, refreshLocalState],
  );

  const flushAndStopTracking = useCallback(async (): Promise<FinishActivityResponse | null> => {
    await stopBackgroundGpsTracking();
    if (!session) return null;

    if (!accessToken) {
      await updateLocalSessionStatus(session.sessionId, 'finished');
      await refreshLocalState();
      return null;
    }

    // Drain any bulk unsynced batches first, leaving <= MAX_BATCH_SIZE for /finish
    try {
      await syncSessionGpsPoints(session.sessionId, accessToken);
    } catch {
      // Fall through to try sending remaining points directly with /finish
    }

    const remaining = await getUnsyncedGpsPoints(
      session.sessionId,
      GPS_RULES.MAX_BATCH_SIZE,
    );
    const finished = await finishActivityApi(
      accessToken,
      session.sessionId,
      remaining,
    );

    if (remaining.length > 0) {
      await markGpsPointsSynced(
        session.sessionId,
        remaining.map((p) => p.sequenceNumber),
      );
    }

    await updateLocalSessionStatus(session.sessionId, 'finished');
    await refreshLocalState();
    return finished;
  }, [session, accessToken, refreshLocalState]);

  return {
    session,
    points,
    unsyncedCount,
    permissions,
    error,
    beginSession,
    flushAndStopTracking,
    refreshLocalState,
  };
}
