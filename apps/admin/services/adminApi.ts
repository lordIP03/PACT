import type { ApiResponse, ReviewDecision } from '@pact/shared';

const DEFAULT_API_URL = 'http://localhost:4000/api/v1';

export function getAdminApiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_URL;
}

async function fetchJson<T>(
  path: string,
  options: RequestInit & { accessToken?: string } = {},
): Promise<T> {
  const { accessToken, headers, ...rest } = options;
  const res = await fetch(`${getAdminApiUrl()}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
  });

  const payload = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !payload.success || payload.data === undefined) {
    throw new Error(
      typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${res.status})`,
    );
  }
  return payload.data;
}

export interface AdminUserProfile {
  id: string;
  email: string;
  name: string | null;
  isAdmin: boolean;
}

export interface ReviewListItem {
  id: string;
  activitySessionId: string;
  reportedAt: string;
  reason: string;
  reviewStatus: 'pending' | 'approved' | 'rejected';
  user: { id: string; email: string; name: string | null };
  activitySession: {
    id: string;
    status: string;
    startedAt: string | null;
    trackingStoppedAt: string | null;
    elapsedDurationSeconds: number | null;
    distanceMeters: number | null;
    commitment: {
      id: string;
      scheduledStartAt: string;
      timezone: string;
      plannedDurationSeconds: number | null;
      plannedDistanceMeters: number | null;
      stakeAmountPaise: number;
      status: string;
      settledAt: string | null;
    };
  };
  adminReview: {
    id: string;
    decision: ReviewDecision;
    decisionReason: string;
    reviewedAt: string;
    admin: { id: string; email: string; name: string | null };
  } | null;
}

export interface GpsPointRecord {
  id: string;
  sequenceNumber: number;
  latitude: number;
  longitude: number;
  recordedAt: string;
  accuracyMeters: number | null;
  speedMs: number | null;
}

export interface ReviewDetailResponse {
  report: ReviewListItem & {
    evidenceJson: {
      startedAt?: string | null;
      trackingStoppedAt?: string | null;
      elapsedDurationSecondsBeforeInterruption?: number;
      distanceMetersBeforeInterruption?: number;
      totalGpsPoints?: number;
      validGpsPoints?: number;
      rejectedGpsPoints?: number;
      lastRecordedPoint?: {
        sequenceNumber: number;
        latitude: number;
        longitude: number;
        recordedAt: string;
        accuracyMeters: number | null;
      } | null;
      appEvents?: Array<{
        event: string;
        timestamp: string;
        detail?: string;
      }>;
    } | null;
    activitySession: ReviewListItem['activitySession'] & {
      gpsPoints: GpsPointRecord[];
    };
  };
  gpsPointCount: number;
  lastGpsPoint: GpsPointRecord | null;
}

export async function adminLogin(
  email: string,
  password: string,
): Promise<{ accessToken: string; user: AdminUserProfile }> {
  const tokens = await fetchJson<{ accessToken: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  const profile = await fetchJson<{ user: AdminUserProfile }>('/users/me', {
    accessToken: tokens.accessToken,
  });

  if (!profile.user.isAdmin) {
    throw new Error('This account does not have internal admin permissions.');
  }

  return { accessToken: tokens.accessToken, user: profile.user };
}

export function fetchAdminReviews(
  accessToken: string,
  status: 'pending' | 'approved' | 'rejected' | 'all',
) {
  return fetchJson<{
    items: ReviewListItem[];
    total: number;
    page: number;
    pageSize: number;
  }>(`/admin/reviews?status=${status}&page=1&pageSize=50`, { accessToken });
}

export function fetchAdminReviewDetail(accessToken: string, reportId: string) {
  return fetchJson<ReviewDetailResponse>(`/admin/reviews/${reportId}`, {
    accessToken,
  });
}

export function submitReviewDecisionApi(
  accessToken: string,
  reportId: string,
  decision: 'approved' | 'rejected',
  decisionReason: string,
) {
  return fetchJson<{ isDuplicate: boolean }>(`/admin/reviews/${reportId}/decision`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ decision, decisionReason }),
  });
}
