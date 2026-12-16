import { GPS_RULES, type GpsSampleInput } from '@pact/shared';
import { uploadGpsBatchApi } from '@/services/apiClient';
import { flushSessionGpsPoints, syncSessionGpsPoints } from '@/services/gpsSync';
import { getUnsyncedGpsPoints, markGpsPointsSynced } from '@/storage/gpsDatabase';

jest.mock('@/storage/gpsDatabase', () => ({
  getUnsyncedGpsPoints: jest.fn(),
  markGpsPointsSynced: jest.fn(),
}));
jest.mock('@/services/apiClient', () => ({ uploadGpsBatchApi: jest.fn() }));

const upload = jest.mocked(uploadGpsBatchApi);
const size = GPS_RULES.MAX_BATCH_SIZE;
const session = 'run-1';
let queue: GpsSampleInput[];

beforeEach(() => {
  jest.resetAllMocks();
  queue = Array.from({ length: 2 * size + 1 }, (_, sequenceNumber) => ({
    sequenceNumber,
    latitude: 12.97,
    longitude: 77.59,
    recordedAt: new Date(sequenceNumber * 3000).toISOString(),
  }));
  jest.mocked(getUnsyncedGpsPoints).mockImplementation(async (_, limit) => queue.slice(0, limit));
  jest.mocked(markGpsPointsSynced).mockImplementation(async (_, sequences) => {
    queue = queue.filter((point) => !sequences.includes(point.sequenceNumber));
  });
  upload.mockImplementation(async (_, activitySessionId, points) => ({
    activitySessionId,
    acceptedSequenceNumbers: points.map((p) => p.sequenceNumber),
    duplicateSequenceNumbers: [],
    totalPointsStored: points.length,
  }));
});

it('drains every batch before finalization even when a periodic sync is running', async () => {
  await Promise.all([
    syncSessionGpsPoints(session, 'token'),
    flushSessionGpsPoints(session, 'token'),
  ]);
  expect(upload.mock.calls.map(([, , batch]) => batch.length)).toEqual([size, size, 1]);
  expect(queue).toHaveLength(0);
});

it('keeps offline samples, then accepts duplicate acknowledgements on retry', async () => {
  upload.mockRejectedValueOnce(new Error('offline'));
  await expect(flushSessionGpsPoints(session, 'token')).rejects.toThrow('offline');
  expect(queue).toHaveLength(2 * size + 1);
  upload.mockResolvedValueOnce({
    activitySessionId: session,
    acceptedSequenceNumbers: [],
    duplicateSequenceNumbers: queue.slice(0, size).map((p) => p.sequenceNumber),
    totalPointsStored: size,
  });
  await flushSessionGpsPoints(session, 'token');
  expect(queue).toHaveLength(0);
  expect(upload.mock.calls[0][2]).toEqual(upload.mock.calls[1][2]);
});

it.each([session, 'another-run'])('rejects an incomplete or mismatched acknowledgement for %s', async (id) => {
  upload.mockResolvedValueOnce({
    activitySessionId: id,
    acceptedSequenceNumbers: id === session ? [0] : queue.map((p) => p.sequenceNumber),
    duplicateSequenceNumbers: [],
    totalPointsStored: 1,
  });
  await expect(flushSessionGpsPoints(session, 'token')).rejects.toThrow('not fully confirmed');
  expect(markGpsPointsSynced).not.toHaveBeenCalled();
  expect(upload).toHaveBeenCalledTimes(1);
});

it('checks again if a final sample was stored as an existing upload was ending', async () => {
  jest.mocked(getUnsyncedGpsPoints).mockResolvedValueOnce([]);
  await Promise.all([
    syncSessionGpsPoints(session, 'token'),
    flushSessionGpsPoints(session, 'token'),
  ]);
  expect(queue).toHaveLength(0);
});
