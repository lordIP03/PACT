import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import {
  appendLocalGpsPoints,
  getLocalActiveSession,
} from '@/storage/gpsDatabase';
import { syncSessionGpsPoints } from '@/services/gpsSync';

export const PACT_LOCATION_TASK = 'PACT_BACKGROUND_RUN_TRACKING';

interface LocationTaskBody {
  locations?: Location.LocationObject[];
}

// Register background location task at module top-level so headless Android wakes work.
if (!TaskManager.isTaskDefined(PACT_LOCATION_TASK)) {
  TaskManager.defineTask<LocationTaskBody>(
    PACT_LOCATION_TASK,
    async ({ data, error }) => {
      if (error || !data?.locations?.length) return;

      const activeSession = await getLocalActiveSession();
      if (!activeSession) return;

      const samples = data.locations.map((loc) => ({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        recordedAt: new Date(loc.timestamp).toISOString(),
        accuracyMeters:
          typeof loc.coords.accuracy === 'number' && loc.coords.accuracy >= 0
            ? loc.coords.accuracy
            : null,
        speedMs:
          typeof loc.coords.speed === 'number' && loc.coords.speed >= 0
            ? loc.coords.speed
            : null,
      }));

      await appendLocalGpsPoints(activeSession.sessionId, samples);

      // Opportunistic sync; failures keep samples safely buffered in SQLite.
      try {
        await syncSessionGpsPoints(activeSession.sessionId);
      } catch {
        // Offline or transient failure — will retry on next batch or finalization.
      }
    },
  );
}

export interface LocationPermissionStatus {
  servicesEnabled: boolean;
  foregroundGranted: boolean;
  backgroundGranted: boolean;
}

/**
 * Checks device location services and foreground/background permission states.
 */
export async function checkTrackingPermissions(): Promise<LocationPermissionStatus> {
  const servicesEnabled = await Location.hasServicesEnabledAsync();
  const fg = await Location.getForegroundPermissionsAsync();
  const bg = await Location.getBackgroundPermissionsAsync();

  return {
    servicesEnabled,
    foregroundGranted: fg.status === Location.PermissionStatus.GRANTED,
    backgroundGranted: bg.status === Location.PermissionStatus.GRANTED,
  };
}

/**
 * Requests foreground then background location permissions required for
 * screen-off and backgrounded running tracking.
 */
export async function requestTrackingPermissions(): Promise<LocationPermissionStatus> {
  const servicesEnabled = await Location.hasServicesEnabledAsync();
  const fg = await Location.requestForegroundPermissionsAsync();
  const foregroundGranted = fg.status === Location.PermissionStatus.GRANTED;

  if (!foregroundGranted) {
    return {
      servicesEnabled,
      foregroundGranted: false,
      backgroundGranted: false,
    };
  }

  const bg = await Location.requestBackgroundPermissionsAsync();
  return {
    servicesEnabled,
    foregroundGranted,
    backgroundGranted: bg.status === Location.PermissionStatus.GRANTED,
  };
}

/**
 * Starts Android foreground-service GPS location updates for the active session.
 */
export async function startBackgroundGpsTracking(): Promise<void> {
  const alreadyStarted = await Location.hasStartedLocationUpdatesAsync(
    PACT_LOCATION_TASK,
  );
  if (alreadyStarted) return;

  await Location.startLocationUpdatesAsync(PACT_LOCATION_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 3000,
    distanceInterval: 5,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'PACT Run Tracking Active',
      notificationBody:
        'Recording your GPS route for your active running commitment.',
      notificationColor: '#173F35',
    },
  });
}

/**
 * Stops background GPS location updates if currently running.
 */
export async function stopBackgroundGpsTracking(): Promise<void> {
  const started = await Location.hasStartedLocationUpdatesAsync(
    PACT_LOCATION_TASK,
  );
  if (started) {
    await Location.stopLocationUpdatesAsync(PACT_LOCATION_TASK);
  }
}
