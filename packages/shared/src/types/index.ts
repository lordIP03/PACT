// ─── Enums ───────────────────────────────────────────────────────────────────

export enum ActivityType {
  RUNNING = 'running',
}

export enum CommitmentStatus {
  PENDING = 'pending',
  LOCKED = 'locked',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
  SUCCESSFUL = 'successful',
  SETTLED = 'settled',
}

export enum ActivityStatus {
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  SUCCESSFUL = 'successful',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  INTERRUPTED = 'interrupted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export enum LedgerEntryType {
  DEMO_TOPUP = 'demo_topup',
  COMMITMENT_LOCK = 'commitment_lock',
  COMMITMENT_RETURN = 'commitment_return',
  COMMITMENT_FORFEITURE = 'commitment_forfeiture',
  CANCELLATION_RELEASE = 'cancellation_release',
}

export enum ReviewDecision {
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

// ─── API Shapes ───────────────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ─── Domain types ─────────────────────────────────────────────────────────────

export interface WalletSummary {
  availableBalancePaise: number;
  lockedBalancePaise: number;
  totalReturnedPaise: number;
  totalForfeitedPaise: number;
  totalCharityAllocatedPaise: number;
}

export interface CommitmentRules {
  minimumStakePaise: number;
  minimumDistanceMeters: number;
  graceWindowMinutes: number;
  cancellationCutoffHours: number;
  minimumDurationPercent: number;
}

export interface GpsSampleInput {
  sequenceNumber: number;
  latitude: number;
  longitude: number;
  recordedAt: string;
  accuracyMeters?: number | null;
  speedMs?: number | null;
}

export interface GpsBatchUploadResult {
  activitySessionId: string;
  acceptedSequenceNumbers: number[];
  duplicateSequenceNumbers: number[];
  totalPointsStored: number;
}
