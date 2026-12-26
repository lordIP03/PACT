# PACT API Reference

Base path: `/api/v1`

All monetary values are stored and returned as **integer paise** (`1 INR = 100 paise`).  
All authenticated endpoints require `Authorization: Bearer <accessToken>`.

## Standard Response Envelope

```json
{
  "success": true,
  "data": {}
}
```

Error response:

```json
{
  "success": false,
  "error": "Error message or Zod validation details"
}
```

Common status codes:
- `400` — Validation error
- `401` — Missing, invalid, or expired token
- `403` — Forbidden (e.g. non-admin on admin route, or disabled feature flag)
- `404` — Resource or route not found
- `409` — Conflict (e.g. duplicate email)
- `429` — Rate limit exceeded

---

## Health

### `GET /api/v1/health`
Returns service status and live database connectivity check.

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "pact-backend",
    "timestamp": "2026-12-01T00:00:00.000Z",
    "version": "0.1.0",
    "checks": {
      "database": "ok"
    }
  }
}
```

---

## Authentication

### `POST /api/v1/auth/register`
Registers a new user via Supabase Auth and creates a `User` + empty `Wallet` row (zero default balance).

**Request:**
```json
{
  "email": "runner@example.com",
  "password": "StrongPassword123",
  "name": "Runner Name"
}
```

**Response `201`:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "runner@example.com",
      "name": "Runner Name"
    },
    "message": "Registration successful. Please sign in."
  }
}
```

### `POST /api/v1/auth/login`
Signs in via Supabase Auth and returns bearer tokens.

**Request:**
```json
{
  "email": "runner@example.com",
  "password": "StrongPassword123"
}
```

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "accessToken": "jwt",
    "refreshToken": "token",
    "expiresAt": 1700000000
  }
}
```

### `POST /api/v1/auth/refresh`
Exchanges a refresh token for a new session.

---

## Users

### `GET /api/v1/users/me` *(Auth required)*
Returns the authenticated user's profile.

### `PATCH /api/v1/users/me` *(Auth required)*
Updates permitted profile fields (`name`).

---

## Simulated Wallet & Ledger

> All balances are **simulated** and derived dynamically from immutable `WalletLedgerEntry` rows. New users start with `0` balance.

### `GET /api/v1/wallet` *(Auth required)*
Returns the user's simulated wallet balance summary in paise.

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "availableBalancePaise": 50000,
    "lockedBalancePaise": 0,
    "totalReturnedPaise": 0,
    "totalForfeitedPaise": 0,
    "totalCharityAllocatedPaise": 0
  }
}
```

### `GET /api/v1/wallet/transactions` *(Auth required)*
Returns paginated immutable ledger entries ordered newest-first.

**Query params:**
- `page` (integer >= 1, default `1`)
- `pageSize` (integer 1–100, default `20`)

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "uuid",
        "entryType": "demo_topup",
        "amountPaise": 50000,
        "description": "[DEMO] Simulated funds added for testing. Not real money.",
        "referenceId": "demo-topup:user-id:key",
        "createdAt": "2026-12-01T00:00:00.000Z",
        "commitmentId": null
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 20
  }
}
```

### `POST /api/v1/wallet/demo-topups` *(Auth required, feature-flagged by `DEMO_TOPUP_ENABLED`)*
Adds clearly labelled **simulated/demo funds** to the user's wallet. Never processes real money.

**Request:**
```json
{
  "amountRupees": 500,
  "idempotencyKey": "optional-client-key"
}
```
*(May alternatively supply `Idempotency-Key` HTTP header.)*

**Response `201` (created) or `200` (idempotent duplicate):**
```json
{
  "success": true,
  "data": {
    "isDuplicate": false,
    "notice": "[DEMO] These are simulated funds only. Not real money.",
    "entry": {
      "id": "uuid",
      "amountPaise": 50000,
      "amountRupees": 500,
      "entryType": "demo_topup",
      "description": "[DEMO] Simulated funds added for testing. Not real money.",
      "createdAt": "2026-12-01T00:00:00.000Z"
    },
    "newBalance": {
      "availableBalancePaise": 50000,
      "lockedBalancePaise": 0,
      "totalReturnedPaise": 0,
      "totalForfeitedPaise": 0,
      "totalCharityAllocatedPaise": 0
    }
  }
}
```

---

## Commitments

### `POST /api/v1/commitments` *(Auth required)*
Creates a running commitment and atomically locks the simulated stake in the wallet ledger.

Supply exactly one goal field. Use `plannedDurationMinutes` for 1–360 whole minutes or
`plannedDistanceMeters` for a whole number of metres starting at 1,000. For example,
replace `"plannedDurationMinutes": 30` with `"plannedDistanceMeters": 2500` for a 2.5 km run.
Timed pacts require 75% of the planned duration and at least 1 km of GPS distance.
Distance pacts require the full chosen distance with no minimum time. Both use the
same start window, cancellation cutoff and GPS evidence checks.

The commitment returned by the API has a null value for the unused goal. A distance
pact has `minimumDurationSeconds: 0` and `minimumDistanceMeters` equal to its planned distance.

**Request:**
```json
{
  "activityType": "running",
  "scheduledStartAt": "2026-12-02T05:30:00+05:30",
  "timezone": "Asia/Kolkata",
  "plannedDurationMinutes": 30,
  "stakeAmountPaise": 5000,
  "rulesAccepted": true,
  "idempotencyKey": "optional-client-key"
}
```

**Response `201` (created) or `200` (idempotent duplicate):**
```json
{
  "success": true,
  "data": {
    "isDuplicate": false,
    "commitment": {
      "id": "uuid",
      "activityType": "running",
      "scheduledStartAt": "2026-12-02T00:00:00.000Z",
      "timezone": "Asia/Kolkata",
      "plannedDurationSeconds": 1800,
      "plannedDistanceMeters": null,
      "minimumDurationSeconds": 1350,
      "minimumDistanceMeters": 1000,
      "stakeAmountPaise": 5000,
      "cancellationDeadlineAt": "2026-12-01T22:00:00.000Z",
      "latestStartAt": "2026-12-02T00:20:00.000Z",
      "status": "pending",
      "rulesAcceptedAt": "2026-12-01T10:00:00.000Z"
    },
    "wallet": {
      "availableBalancePaise": 45000,
      "lockedBalancePaise": 5000,
      "totalReturnedPaise": 0,
      "totalForfeitedPaise": 0,
      "totalCharityAllocatedPaise": 0
    }
  }
}
```

### `GET /api/v1/commitments` *(Auth required)*
Lists the authenticated user's commitments (auto-syncs any commitments past their 2-hour cutoff to `locked`).

**Query params:**
- `status` (`pending | locked | cancelled | failed | successful | settled`, optional)
- `page` (integer >= 1, default `1`)
- `pageSize` (integer 1–100, default `20`)

### `GET /api/v1/commitments/:id` *(Auth required)*
Returns a single commitment owned by the authenticated user. Returns `404` if not found or owned by another user.

### `POST /api/v1/commitments/:id/cancel` *(Auth required)*
Cancels a `pending` commitment before the 2-hour cutoff and releases the simulated stake back to available balance. Idempotent on already-cancelled commitments (`isDuplicate: true`). Returns `409` after the 2-hour cutoff or in non-cancellable states.

---

## Activities & GPS Tracking

### `POST /api/v1/activities/start` *(Auth required)*
Starts a GPS-tracked session for a commitment. Server-authoritative timestamp checks ensure the session starts between `scheduledStartAt` and `latestStartAt` (scheduled start + 20 minutes). Idempotent if already `in_progress`.

**Request:**
```json
{
  "commitmentId": "uuid"
}
```

**Response `201` (started) or `200` (idempotent retry):**
```json
{
  "success": true,
  "data": {
    "isDuplicate": false,
    "activitySession": {
      "id": "uuid",
      "commitmentId": "uuid",
      "startedAt": "2026-12-01T10:15:00.000Z",
      "status": "in_progress"
    },
    "commitment": {
      "id": "uuid",
      "status": "locked",
      "minimumDurationSeconds": 1350,
      "minimumDistanceMeters": 1000
    },
    "nextSequenceNumber": 0
  }
}
```

### `POST /api/v1/activities/:id/locations` *(Auth required)*
Idempotent batch upload of GPS samples (1–100 points per batch). Samples are deduplicated by `(activitySessionId, sequenceNumber)`.

**Request:**
```json
{
  "points": [
    {
      "sequenceNumber": 0,
      "latitude": 12.9716,
      "longitude": 77.5946,
      "recordedAt": "2026-12-01T10:15:05.000Z",
      "accuracyMeters": 6.5,
      "speedMs": 2.8
    }
  ]
}
```

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "activitySessionId": "uuid",
    "acceptedSequenceNumbers": [0],
    "duplicateSequenceNumbers": [],
    "totalPointsStored": 1
  }
}
```

### `GET /api/v1/activities/:id` *(Auth required)*
Returns the activity session details, linked commitment rules, `pointCount`, `lastPoint`, and ordered `gpsPoints` for the authenticated owner.

### `POST /api/v1/activities/:id/finish` *(Auth required)*
Finalizes an `in_progress` activity session, optionally ingests trailing `finalPoints` (up to 100 samples), computes server-authoritative elapsed duration, Haversine distance (filtering samples with `accuracyMeters > 50`), and average speed, and evaluates the outcome. Idempotent on already-finalized sessions.

**Request:**
```json
{
  "finalPoints": [
    {
      "sequenceNumber": 3,
      "latitude": 12.9825,
      "longitude": 77.5946,
      "recordedAt": "2026-12-01T10:38:00.000Z",
      "accuracyMeters": 7.0,
      "speedMs": 2.4
    }
  ]
}
```

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "isDuplicate": false,
    "activitySession": {
      "id": "uuid",
      "status": "successful",
      "startedAt": "2026-12-01T10:15:00.000Z",
      "finishedAt": "2026-12-01T10:38:00.000Z",
      "elapsedDurationSeconds": 1380,
      "distanceMeters": 1212.45,
      "averageSpeedMs": 0.88
    },
    "evaluation": {
      "outcome": "successful",
      "passedGraceWindow": true,
      "passedDuration": true,
      "passedDistance": true,
      "insufficientGpsEvidence": false,
      "elapsedDurationSeconds": 1380,
      "minimumDurationSeconds": 1350,
      "distanceMeters": 1212.45,
      "minimumDistanceMeters": 1000,
      "averageSpeedMs": 0.88,
      "validPointCount": 4,
      "rejectedPointCount": 0
    }
  }
}
```

---

## Settlement & Charity

Settlement is atomic and runs exactly once per commitment (triggered automatically on activity completion/failure, expired no-show, or admin review decision):
- **Successful commitment:** 100% of stake returned via `commitment_return` ledger entry (`CommitmentStatus.settled`). Zero platform fee, zero rewards.
- **Failed commitment:** 100% of stake forfeited via `commitment_forfeiture` ledger entry and 100% recorded in `CharityAllocation` (`CommitmentStatus.settled`).
- **Interrupted / Under Review:** Not settled automatically; stake remains locked pending technical review.

### `GET /api/v1/charity/summary` *(Auth required)*
Returns the authenticated user's simulated charity allocation total and individual allocation records.

---

## Technical Interruption & Admin Review

### `POST /api/v1/activities/:id/report-issue` *(Auth required)*
Reports a technical interruption within 24 hours of the incident, ingests any trailing GPS samples, preserves app lifecycle events and last recorded point in `evidenceJson`, and transitions the activity to `under_review`. Stake remains locked and is never auto-forfeited while pending review. Idempotent on duplicate reports.

**Request:**
```json
{
  "reason": "Phone rebooted unexpectedly at 18 minutes during the run.",
  "trackingStoppedAt": "2026-12-01T10:33:00.000Z",
  "appEvents": [
    {
      "event": "process_relaunch_after_crash",
      "timestamp": "2026-12-01T10:35:00.000Z"
    }
  ],
  "trailingPoints": []
}
```

### `GET /api/v1/admin/reviews` *(Admin auth required — `403` for ordinary users)*
Lists technical interruption reports filtered by `?status=pending|approved|rejected|all` (defaults to `pending`).

### `GET /api/v1/admin/reviews/:id` *(Admin auth required)*
Returns full review evidence for a report: user info, commitment details, activity metrics, ordered `gpsPoints`, `lastGpsPoint`, `evidenceJson`, and `adminReview` audit record.

### `POST /api/v1/admin/reviews/:id/decision` *(Admin auth required)*
Records an auditable `approved` or `rejected` decision with a mandatory `decisionReason` and triggers a single atomic settlement:
- `approved`: 100% stake returned to runner (`commitment_return`)
- `rejected`: 100% stake forfeited to charity (`commitment_forfeiture` + `CharityAllocation`)

**Request:**
```json
{
  "decision": "approved",
  "decisionReason": "GPS trace confirms 1.2km and 19m before OS process kill."
}
```
