import * as TaskManager from 'expo-task-manager';
import { appendLocalGpsPoints } from '@/storage/gpsDatabase';
import { stopBackgroundGpsTracking } from '@/services/backgroundLocation';

jest.mock('expo-task-manager', () => ({
  isTaskDefined: () => false,
  defineTask: jest.fn(),
}));
jest.mock('expo-location', () => ({
  hasStartedLocationUpdatesAsync: async () => true,
  stopLocationUpdatesAsync: async () => undefined,
}));
jest.mock('@/storage/gpsDatabase', () => ({
  getLocalActiveSession: async () => ({ sessionId: 'active-run' }),
  appendLocalGpsPoints: jest.fn(),
}));
jest.mock('@/services/gpsSync', () => ({ syncSessionGpsPoints: jest.fn() }));

it('waits for an in-flight SQLite write before draining the last GPS batch', async () => {
  let commit!: () => void;
  const saved = new Promise<void>((resolve) => { commit = resolve; });
  jest.mocked(appendLocalGpsPoints).mockImplementation(async () => {
    await saved;
    return [];
  });
  const [taskName, execute] = jest.mocked(TaskManager.defineTask).mock.calls[0];
  const task = execute({
    data: { locations: [{ timestamp: 1000, coords: { latitude: 10, longitude: 12, speed: -1 } }] },
    error: null,
    executionInfo: { eventId: 'last-fix', taskName },
  });
  const stopped = jest.fn();
  const stop = stopBackgroundGpsTracking().then(stopped);
  await new Promise((resolve) => setImmediate(resolve));
  expect(appendLocalGpsPoints).toHaveBeenCalledWith('active-run', [{
    latitude: 10, longitude: 12, speedMs: null, accuracyMeters: null,
    recordedAt: '1970-01-01T00:00:01.000Z',
  }]);
  expect(stopped).not.toHaveBeenCalled();
  commit();
  await Promise.all([task, stop]);
  expect(stopped).toHaveBeenCalledTimes(1);
});
