import {
  calculateRouteDistance,
  haversineDistanceMeters,
  isUsableGpsSample,
} from '../src/utils/gpsDistance';

describe('gpsDistance utility (unit)', () => {
  it('computes known Haversine distance accurately (~1.11 km per 0.01 deg latitude)', () => {
    const meters = haversineDistanceMeters(12.9716, 77.5946, 12.9816, 77.5946);
    expect(meters).toBeGreaterThan(1100);
    expect(meters).toBeLessThan(1120);
  });

  it('returns 0 for identical coordinates', () => {
    expect(haversineDistanceMeters(12.9716, 77.5946, 12.9716, 77.5946)).toBe(0);
  });

  it('rejects samples with accuracy worse than 50m or invalid coordinates', () => {
    const base = {
      sequenceNumber: 0,
      latitude: 12.9716,
      longitude: 77.5946,
      recordedAt: new Date(),
    };

    expect(isUsableGpsSample({ ...base, accuracyMeters: 12 })).toBe(true);
    expect(isUsableGpsSample({ ...base, accuracyMeters: null })).toBe(true);
    expect(isUsableGpsSample({ ...base, accuracyMeters: 50 })).toBe(true);
    expect(isUsableGpsSample({ ...base, accuracyMeters: 51 })).toBe(false);
    expect(isUsableGpsSample({ ...base, latitude: 95, accuracyMeters: 5 })).toBe(
      false,
    );
  });

  it('orders points by sequenceNumber and excludes poor-accuracy outliers', () => {
    const now = new Date();
    const result = calculateRouteDistance([
      {
        sequenceNumber: 2,
        latitude: 12.9816, // ~1.11 km north of seq 0
        longitude: 77.5946,
        recordedAt: now,
        accuracyMeters: 8,
      },
      {
        sequenceNumber: 1,
        latitude: 28.6139, // huge GPS spike in Delhi with 500m accuracy -> rejected
        longitude: 77.209,
        recordedAt: now,
        accuracyMeters: 500,
      },
      {
        sequenceNumber: 0,
        latitude: 12.9716,
        longitude: 77.5946,
        recordedAt: now,
        accuracyMeters: 6,
      },
    ]);

    expect(result.validPointCount).toBe(2);
    expect(result.rejectedPointCount).toBe(1);
    expect(result.distanceMeters).toBeGreaterThan(1100);
    expect(result.distanceMeters).toBeLessThan(1120);
  });

  it('returns 0 distance when fewer than 2 valid points exist', () => {
    const result = calculateRouteDistance([
      {
        sequenceNumber: 0,
        latitude: 12.9716,
        longitude: 77.5946,
        recordedAt: new Date(),
        accuracyMeters: 5,
      },
    ]);

    expect(result.validPointCount).toBe(1);
    expect(result.distanceMeters).toBe(0);
  });
});
