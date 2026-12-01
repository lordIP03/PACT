import type { ApiResponse, GpsBatchUploadResult, GpsSampleInput } from '@pact/shared';

const DEFAULT_API_URL = 'http://10.0.2.2:4000/api/v1';

export function getApiBaseUrl(): string {
  return process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_API_URL;
}

async function requestJson<T>(
  path: string,
  options: RequestInit & { accessToken?: string },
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
    throw new Error(payload.error ?? `Request failed (${response.status})`);
  }
  return payload.data;
}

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
    plannedDurationSeconds: number;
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
    wallet: {
      availableBalancePaise: number;
      lockedBalancePaise: number;
      totalReturnedPaise: number;
      totalForfeitedPaise: number;
      totalCharityAllocatedPaise: number;
    };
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
