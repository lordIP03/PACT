// All monetary values stored as integer paise (1 INR = 100 paise)
export const PAISE_PER_RUPEE = 100;
// PostgreSQL integer columns store both the stake in paise and the goal in metres.
export const MAX_STORED_INT = 2_147_483_647;

// Commitment rules — these are the agreed MVP settings
export const COMMITMENT_RULES = {
  MINIMUM_STAKE_PAISE: 1000,          // ₹10 minimum
  MINIMUM_DISTANCE_METERS: 1000,      // 1 km minimum
  MAXIMUM_DURATION_MINUTES: 360,
  GRACE_WINDOW_MINUTES: 20,           // 20-minute start grace
  CANCELLATION_CUTOFF_HOURS: 2,       // 2 hours before scheduled start
  MINIMUM_DURATION_PERCENT: 75,       // 75% of planned duration
} as const;

// GPS tracking and sync configuration
export const GPS_RULES = {
  MAX_ACCEPTABLE_ACCURACY_METERS: 50, // Reject wildly inaccurate points from distance calc
  MAX_BATCH_SIZE: 100,                // Max GPS samples per upload request
  SYNC_INTERVAL_MS: 10000,            // Periodic client batch sync interval
} as const;

// Feature flags
export const FEATURE_FLAGS = {
  DEMO_TOPUP_ENABLED: true,           // Simulated funds only — never real money
} as const;

// API version
export const API_VERSION = 'v1';
export const API_BASE = `/api/${API_VERSION}`;
