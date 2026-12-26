import type {
  ApiResponse,
  GpsBatchUploadResult,
  GpsSampleInput,
  PaginatedResponse,
  WalletSummary,
} from '@pact/shared';

const DEFAULT_API_URL = 'http://10.0.2.2:4000/api/v1';

export function getApiBaseUrl(): string {
  return process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_API_URL;
}

function formatApiError(errorField: unknown, fallbackStatus: number): string {
  if (typeof errorField === 'string' && errorField.length > 0) {
    return errorField;
  }
  if (errorField && typeof errorField === 'object') {
    const obj = errorField as {
      formErrors?: string[];
      fieldErrors?: Record<string, string[]>;
    };
    const msgs = [
      ...(obj.formErrors ?? []),
      ...Object.values(obj.fieldErrors ?? {}).flat(),
    ];
    if (msgs.length > 0) return msgs.join(' ');
  }
  return `Request failed (${fallbackStatus})`;
}

async function requestJson<T>(
  path: string,
  options: RequestInit & { accessToken?: string } = {},
): Promise<T> {
  const { accessToken, headers, ...rest } = options;
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
  });

  const payload = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !payload.success || payload.data === undefined) {
    throw new Error(formatApiError(payload.error, response.status));
  }
  return payload.data;
}

// ─── Auth & Profile ──────────────────────────────────────────────────────────

export interface UserProfile {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  isAdmin?: boolean;
}

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt?: number;
}

export function registerApi(body: {
  email: string;
  password: string;
  name?: string;
}) {
  return requestJson<{ user: UserProfile; message: string }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function loginApi(body: { email: string; password: string }) {
  return requestJson<AuthTokensResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function refreshSessionApi(refreshToken: string) {
  return requestJson<AuthTokensResponse>('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
  });
}

export function getMeApi(accessToken: string) {
  return requestJson<{ user: UserProfile }>('/users/me', { accessToken });
}

// ─── Wallet & Charity ────────────────────────────────────────────────────────

export interface LedgerEntryItem {
  id: string;
  entryType: string;
  amountPaise: number;
  description: string;
  referenceId: string | null;
  createdAt: string;
  commitmentId: string | null;
}

export function getWalletApi(accessToken: string) {
  return requestJson<WalletSummary>('/wallet', { accessToken });
}

export function getWalletTransactionsApi(
  accessToken: string,
  page = 1,
  pageSize = 30,
) {
  return requestJson<PaginatedResponse<LedgerEntryItem>>(
    `/wallet/transactions?page=${page}&pageSize=${pageSize}`,
    { accessToken },
  );
}

export function demoTopupApi(
  accessToken: string,
  amountRupees: number,
  idempotencyKey?: string,
) {
  return requestJson<{
    isDuplicate: boolean;
    notice: string;
    newBalance: WalletSummary;
  }>('/wallet/demo-topups', {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ amountRupees, idempotencyKey }),
  });
}

export function getCharitySummaryApi(accessToken: string) {
  return requestJson<{
    totalCharityAllocatedPaise: number;
    notice: string;
    allocations: Array<{
      id: string;
      commitmentId: string;
      amountPaise: number;
      status: string;
      createdAt: string;
    }>;
  }>('/charity/summary', { accessToken });
}

// ─── Commitments ─────────────────────────────────────────────────────────────

export interface CommitmentItem {
  id: string;
  activityType: 'running';
  scheduledStartAt: string;
  timezone: string;
  plannedDurationSeconds: number | null;
  plannedDistanceMeters: number | null;
  minimumDurationSeconds: number;
  minimumDistanceMeters: number;
  stakeAmountPaise: number;
  cancellationDeadlineAt: string;
  latestStartAt: string;
  status: string;
  settledAt: string | null;
  activitySession: {
    id: string;
    status: string;
    startedAt: string | null;
    finishedAt: string | null;
    elapsedDurationSeconds: number | null;
    distanceMeters: number | null;
    averageSpeedMs: number | null;
  } | null;
}

export type PactGoal =
  | { plannedDurationMinutes: number; plannedDistanceMeters?: never }
  | { plannedDistanceMeters: number; plannedDurationMinutes?: never };

export function createCommitmentApi(
  accessToken: string,
  payload: PactGoal & {
    activityType: 'running';
    scheduledStartAt: string;
    timezone: string;
    stakeAmountPaise: number;
    rulesAccepted: true;
    idempotencyKey?: string;
  },
) {
  return requestJson<{
    isDuplicate: boolean;
    commitment: CommitmentItem;
    wallet: WalletSummary;
  }>('/commitments', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function listCommitmentsApi(accessToken: string, page = 1, pageSize = 50) {
  return requestJson<PaginatedResponse<CommitmentItem>>(
    `/commitments?page=${page}&pageSize=${pageSize}`,
    { accessToken },
  );
}

export function getCommitmentApi(accessToken: string, commitmentId: string) {
  return requestJson<{ commitment: CommitmentItem }>(
    `/commitments/${commitmentId}`,
    { accessToken },
  );
}

export function cancelCommitmentApi(accessToken: string, commitmentId: string) {
  return requestJson<{
    isDuplicate: boolean;
    commitment: CommitmentItem;
    wallet: WalletSummary;
  }>(`/commitments/${commitmentId}/cancel`, {
    method: 'POST',
    accessToken,
  });
}

// ─── Activities & GPS ────────────────────────────────────────────────────────

export interface StartActivityResponse {
  isDuplicate: boolean;
  activitySession: {
    id: string;
    commitmentId: string;
    startedAt: string;
    status: string;
  };
  commitment: {
    id: string;
    plannedDurationSeconds: number | null;
    plannedDistanceMeters: number | null;
    minimumDurationSeconds: number;
    minimumDistanceMeters: number;
  };
  nextSequenceNumber: number;
}

export function startActivityApi(
  accessToken: string,
  commitmentId: string,
): Promise<StartActivityResponse> {
  return requestJson<StartActivityResponse>('/activities/start', {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ commitmentId }),
  });
}

export function uploadGpsBatchApi(
  accessToken: string,
  activitySessionId: string,
  points: GpsSampleInput[],
): Promise<GpsBatchUploadResult> {
  return requestJson<GpsBatchUploadResult>(
    `/activities/${activitySessionId}/locations`,
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ points }),
    },
  );
}

export interface FinishActivityResponse {
  isDuplicate: boolean;
  activitySession: {
    id: string;
    commitmentId: string;
    startedAt: string;
    finishedAt: string;
    elapsedDurationSeconds: number;
    distanceMeters: number;
    averageSpeedMs: number;
    status: string;
  };
  evaluation: {
    outcome: 'successful' | 'failed' | 'interrupted';
    passedGraceWindow: boolean;
    passedDuration: boolean;
    passedDistance: boolean;
    insufficientGpsEvidence: boolean;
    elapsedDurationSeconds: number;
    minimumDurationSeconds: number;
    distanceMeters: number;
    minimumDistanceMeters: number;
    averageSpeedMs: number;
  } | null;
  settlement: {
    isDuplicate: boolean;
    outcome: 'successful' | 'failed';
    settledAt: string;
    wallet: WalletSummary;
  } | null;
}

export function finishActivityApi(
  accessToken: string,
  activitySessionId: string,
  finalPoints: GpsSampleInput[] = [],
): Promise<FinishActivityResponse> {
  return requestJson<FinishActivityResponse>(
    `/activities/${activitySessionId}/finish`,
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ finalPoints }),
    },
  );
}

export interface ActivityDetailResponse {
  activitySession: {
    id: string;
    commitmentId: string;
    startedAt: string | null;
    finishedAt: string | null;
    elapsedDurationSeconds: number | null;
    distanceMeters: number | null;
    averageSpeedMs: number | null;
    status: string;
    trackingStoppedAt: string | null;
    technicalReport: {
      id: string;
      reportedAt: string;
      reason: string;
      reviewStatus: string;
    } | null;
  };
  commitment: CommitmentItem;
  pointCount: number;
  gpsPoints: GpsSampleInput[];
}

export function getActivityApi(accessToken: string, activitySessionId: string) {
  return requestJson<ActivityDetailResponse>(
    `/activities/${activitySessionId}`,
    { accessToken },
  );
}

export interface ReportIssueRequest {
  reason: string;
  trackingStoppedAt?: string;
  appEvents?: Array<{ event: string; timestamp: string; detail?: string }>;
  trailingPoints?: GpsSampleInput[];
}

export interface ReportIssueResponse {
  isDuplicate: boolean;
  report: {
    id: string;
    activitySessionId: string;
    reportedAt: string;
    reason: string;
    reviewStatus: string;
  };
  activitySession: {
    id: string;
    status: string;
  };
}

export function reportTechnicalIssueApi(
  accessToken: string,
  activitySessionId: string,
  payload: ReportIssueRequest,
): Promise<ReportIssueResponse> {
  return requestJson<ReportIssueResponse>(
    `/activities/${activitySessionId}/report-issue`,
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify(payload),
    },
  );
}
