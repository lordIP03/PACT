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

const pendingWrites = new Set<Promise<string | undefined>>();

async function bufferLocations(locations: Location.LocationObject[]) {
  const session = await getLocalActiveSession();
  if (!session) return;

  const samples = locations.map(({ coords, timestamp }) => ({
    latitude: coords.latitude,
    longitude: coords.longitude,
    recordedAt: new Date(timestamp).toISOString(),
    accuracyMeters: coords.accuracy != null && coords.accuracy >= 0 ? coords.accuracy : null,
    speedMs: coords.speed != null && coords.speed >= 0 ? coords.speed : null,
  }));
  await appendLocalGpsPoints(session.sessionId, samples);
  return session.sessionId;
}

// Register background location task at module top-level so headless Android wakes work.
if (!TaskManager.isTaskDefined(PACT_LOCATION_TASK)) {
  TaskManager.defineTask<LocationTaskBody>(
    PACT_LOCATION_TASK,
    async ({ data, error }) => {
      if (error || !data?.locations?.length) return;

      const write = bufferLocations(data.locations);
      pendingWrites.add(write);
      const sessionId = await write.finally(() => pendingWrites.delete(write));
      if (!sessionId) return;

      // Opportunistic sync; failures keep samples safely buffered in SQLite.
      try {
        await syncSessionGpsPoints(sessionId);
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
  // Already dispatched callbacks may still be writing the final GPS fix.
  await Promise.all(pendingWrites);
}
