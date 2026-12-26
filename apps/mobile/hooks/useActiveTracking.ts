import { useCallback, useEffect, useState } from 'react';
import { GPS_RULES, type GpsSampleInput } from '@pact/shared';
import {
  getLocalActiveSession,
  getLocalSessionStats,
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
  flushSessionGpsPoints,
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

      const active = await getLocalActiveSession();
      if (active) {
        await refreshLocalState();
        if (active.commitmentId !== commitmentId) {
          setError('Finish or report your active run before starting another.');
        }
        return;
      }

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
      if (!permStatus.backgroundGranted) {
        setError('In Android Settings, allow location all the time so PACT can track your run with the screen locked.');
        return;
      }

      const started = await startActivityApi(accessToken, commitmentId);
      const localSession: LocalActiveSession = {
        sessionId: started.activitySession.id,
        commitmentId: started.commitment.id,
        startedAt: started.activitySession.startedAt,
        // The local GPS cache has a non-null duration column, even for untimed runs.
        plannedDurationSeconds: started.commitment.plannedDurationSeconds ?? 0,
        nextSequenceNumber: started.nextSequenceNumber,
        status: 'in_progress',
      };

      await saveLocalActiveSession(localSession);
      try {
        await startBackgroundGpsTracking();
      } finally {
        // If Android cannot start tracking, keep the report action accessible.
        await refreshLocalState();
      }
    },
    [accessToken, refreshLocalState],
  );

  const flushAndStopTracking = useCallback(async (): Promise<FinishActivityResponse | null> => {
    if (!session) return null;

    if (!accessToken) {
      throw new Error('Sign in again to sync and finish your saved run.');
    }

    await stopBackgroundGpsTracking();
    await flushSessionGpsPoints(session.sessionId, accessToken);
    const finished = await finishActivityApi(accessToken, session.sessionId);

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
