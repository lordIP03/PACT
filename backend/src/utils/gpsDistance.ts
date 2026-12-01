import { GPS_RULES } from '@pact/shared';

export interface GpsCoordinateSample {
  sequenceNumber: number;
  latitude: number;
  longitude: number;
  recordedAt: Date;
  accuracyMeters: number | null;
}

export interface DistanceCalculationResult {
  distanceMeters: number;
  validPointCount: number;
  rejectedPointCount: number;
}

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes great-circle distance in meters between two WGS84 coordinates
 * using the Haversine formula.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Determines whether a GPS sample has acceptable accuracy and valid coordinates
 * for inclusion in distance calculation.
 */
export function isUsableGpsSample(
  sample: GpsCoordinateSample,
  maxAccuracyMeters: number = GPS_RULES.MAX_ACCEPTABLE_ACCURACY_METERS,
): boolean {
  if (
    !Number.isFinite(sample.latitude) ||
    !Number.isFinite(sample.longitude) ||
    sample.latitude < -90 ||
    sample.latitude > 90 ||
    sample.longitude < -180 ||
    sample.longitude > 180
  ) {
    return false;
  }

  if (
    sample.accuracyMeters !== null &&
    (!Number.isFinite(sample.accuracyMeters) ||
      sample.accuracyMeters < 0 ||
      sample.accuracyMeters > maxAccuracyMeters)
  ) {
    return false;
  }

  return true;
}

/**
 * Calculates total distance across ordered GPS samples after filtering out
 * unusable/low-accuracy samples (> MAX_ACCEPTABLE_ACCURACY_METERS).
 */
export function calculateRouteDistance(
  samples: GpsCoordinateSample[],
  maxAccuracyMeters: number = GPS_RULES.MAX_ACCEPTABLE_ACCURACY_METERS,
): DistanceCalculationResult {
  const ordered = [...samples].sort(
    (a, b) => a.sequenceNumber - b.sequenceNumber,
  );

  const usable: GpsCoordinateSample[] = [];
  let rejectedPointCount = 0;

  for (const sample of ordered) {
    if (isUsableGpsSample(sample, maxAccuracyMeters)) {
      usable.push(sample);
    } else {
      rejectedPointCount += 1;
    }
  }

  let distanceMeters = 0;
  for (let i = 1; i < usable.length; i += 1) {
    const prev = usable[i - 1];
    const curr = usable[i];
    distanceMeters += haversineDistanceMeters(
      prev.latitude,
      prev.longitude,
      curr.latitude,
      curr.longitude,
    );
  }

  return {
    distanceMeters: Math.round(distanceMeters * 100) / 100,
    validPointCount: usable.length,
    rejectedPointCount,
  };
}
