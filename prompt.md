# PACT --- MVP Development Prompt

**Document:** `prompt.md`\
**Product:** PACT\
**Purpose:** Master development brief and technical direction for
building the PACT MVP\
**Status:** Approved direction for implementation planning

------------------------------------------------------------------------

## 1. Instructions and source of truth

You are helping build **PACT**, a mobile-first accountability product.

Before making product or implementation decisions, read and follow the
product requirements in:

-   **`appLogic.md`** --- the product vision, MVP scope, commitment
    rules, financial rules, activity verification, cancellation,
    technical interruption handling, user journeys, brand identity, and
    open assumptions.

This file, `prompt.md`, defines the approved technical direction and
development approach. The two documents must be used together:

-   `appLogic.md` is the source of truth for **what PACT should do**.
-   `prompt.md` is the source of truth for **how the MVP should be
    built**.

If the documents appear to conflict, do not silently choose one.
Identify the conflict and ask for clarification. Do not invent product
rules or expand the MVP without approval.

Build a working, testable MVP---not just static screens or a UI mock-up.
Prioritize a reliable end-to-end flow over breadth.

------------------------------------------------------------------------

## 2. Product summary

PACT is a financial-accountability and habit-building app.

A user makes a commitment to complete an activity and commits a
specified amount of simulated money:

-   If the user completes the commitment according to the rules, the
    full committed amount is returned/unlocked.
-   If the user fails after the commitment is locked, the full amount is
    forfeited and recorded as allocated to charity.
-   For the MVP, money is simulated. Do not integrate real payments,
    deposits, withdrawals, or actual charity transfers.

### Initial MVP use case

-   Activity: running only.
-   Platform: Android first.
-   Commitment model: per activity.
-   Future possibility: weekly commitments, but do not implement them in
    the MVP.

### Approved product decisions

  -----------------------------------------------------------------------
  Decision                            MVP value
  ----------------------------------- -----------------------------------
  Initial platform                    Android first

  Mobile architecture                 Cross-platform React Native
                                      codebase, Android release first

  Starting virtual balance            No default balance

  Minimum commitment                  ₹10

  Distance requirement                1 km minimum

  Commitment model                    Per activity

  Start grace period                  20 minutes

  Minimum elapsed duration            75% of planned duration

  Cancellation cutoff                 2 hours before scheduled start

  Successful settlement               100% returned

  Failed settlement                   100% forfeited to charity

  Rewards/vouchers                    Excluded

  Platform fee                        None

  Activity verification               GPS tracking from start to finish

  Walking                             Permitted

  Short breaks                        Permitted

  Advanced fraud detection            Excluded

  Technical interruption claims       Manual admin review

  ORM/database                        Prisma + PostgreSQL
  -----------------------------------------------------------------------

The absence of a default wallet balance means the prototype needs a way
to add **simulated funds** to a user's virtual balance. This is a
development/testing mechanism only. Do not implement a real payment
flow. Make the simulated top-up clearly labelled as test/demo funds and
keep it separate from real payment architecture.

------------------------------------------------------------------------

## 3. Technology stack

Use the following stack unless a genuine technical blocker is
identified. Explain any proposed substitution before making it.

### Mobile application

-   **React Native**
-   **Expo**, using a development build for native functionality
-   **TypeScript**
-   **Expo Router** for navigation
-   **Expo Location** for location permissions and GPS updates
-   **Expo TaskManager** where supported and appropriate for background
    location tasks
-   **Expo SQLite** for local persistence and GPS buffering
-   **TanStack Query** for server-state fetching, caching, and mutations
-   **React Hook Form** for forms
-   A lightweight, maintainable state solution only where local app
    state requires it

Build Android first. Keep the application structure compatible with a
future iOS build, but do not spend MVP time polishing or releasing iOS.

Do not rely on Expo Go for the complete GPS implementation. Use an Expo
development build and test location behavior on physical Android
devices.

### Backend

-   **Node.js**
-   **Express**
-   **TypeScript**
-   REST API architecture
-   Server-side validation for all business rules
-   Centralized error handling and structured logging

The backend is authoritative for commitment deadlines, activity
outcomes, and wallet/ledger changes. The mobile client must never decide
or directly write a financial settlement.

### Database and ORM

-   **PostgreSQL**
-   **Prisma ORM**
-   Prisma migrations committed to version control
-   Use database transactions for multi-step settlement operations
-   Store all money as integer paise, never floating-point rupees
-   Use constraints and unique references to prevent duplicate
    settlement

Use Supabase-managed PostgreSQL as the initial hosting option if
suitable. Keep database access behind the Express backend for
business-critical operations.

### Authentication and infrastructure

-   Supabase Auth may be used for authentication.
-   Express must verify authentication tokens and enforce authorization.
-   Use Supabase Storage only if evidence files or other uploads require
    it.
-   Do not expose service-role keys or privileged credentials in the
    mobile app.
-   Apply appropriate PostgreSQL Row Level Security and database
    permissions as defense in depth.

### Admin dashboard

Build a small web-based admin interface when the dispute workflow is
implemented.

Recommended stack: - Next.js - TypeScript - A simple component system
consistent with PACT's visual identity

The admin interface is for internal PACT reviewers, not ordinary users.
It must use separate admin authorization.

### Development tools

-   VS Code
-   Git and GitHub
-   Android Studio and Android emulator
-   Physical Android device for GPS testing
-   Postman or equivalent API client
-   Expo EAS for Android builds
-   Supabase for managed PostgreSQL/authentication
-   Render or a comparable service for backend hosting
-   Vercel or a comparable service for admin hosting

Do not introduce Docker, Redis, Kubernetes, microservices, event
streaming, or other infrastructure unless a demonstrated MVP requirement
justifies it.

------------------------------------------------------------------------

## 4. Architecture and repository direction

Use a **monorepo** to keep the mobile app, backend, admin app, and
shared types together.

Suggested structure:

``` text
PACT/
├── apps/
│   ├── mobile/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── storage/
│   │   ├── types/
│   │   └── assets/
│   │
│   └── admin/
│       ├── app/
│       ├── components/
│       ├── features/
│       └── services/
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── commitments/
│   │   │   ├── activities/
│   │   │   ├── wallet/
│   │   │   ├── charity/
│   │   │   ├── technical-reports/
│   │   │   └── admin/
│   │   ├── services/
│   │   ├── jobs/
│   │   ├── utils/
│   │   └── server.ts
│   └── tests/
│
├── packages/
│   └── shared/
│       ├── types/
│       ├── validation/
│       └── constants/
│
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│
├── docs/
│   ├── appLogic.md
│   ├── prompt.md
│   ├── technicalSpecs.md
│   └── api.md
│
├── .env.example
├── package.json
└── README.md
```

This is a starting structure, not a requirement to create empty folders
for every possible future feature. Create modules as they are
implemented.

Use shared TypeScript types and validation schemas where this reduces
duplication. Do not put business-critical rules only in the mobile app.

------------------------------------------------------------------------

## 5. Core backend modules

Implement a modular monolith. Do not split the MVP into microservices.

### 5.1 Authentication and users

Responsibilities: - Registration/login through the selected
authentication provider - Token verification in Express - User profile
retrieval and updates - Authorization checks - Admin role enforcement

### 5.2 Commitment engine

Responsibilities: - Create a running commitment - Validate stake against
minimum ₹10 - Validate date/time and planned duration - Calculate
cancellation deadline - Calculate latest eligible start time - Lock
commitments at the cancellation cutoff - Enforce commitment state
transitions - Prevent user cancellation after the cutoff

### 5.3 Activity engine

Responsibilities: - Start a session linked to a valid commitment -
Receive GPS samples in batches - Preserve timestamps and location
accuracy where available - Calculate or validate elapsed duration and
distance - Finish the activity - Determine whether normal success
criteria are met - Support interrupted sessions and technical reports

### 5.4 Settlement engine

Responsibilities: - Receive a final activity outcome from trusted
backend logic - Return the full stake for a successful commitment -
Forfeit the full stake for a failed commitment - Record 100% of a
forfeiture as a charity allocation - Ensure settlement occurs exactly
once - Run all related database changes atomically

The settlement engine must be separate from GPS collection and UI code.

### 5.5 Wallet and ledger

Responsibilities: - Track available simulated funds - Track locked
commitment funds - Record simulated top-ups - Record commitment locks -
Record successful returns - Record forfeitures - Record cancellation
releases - Provide transaction history

Do not let clients directly change balances. Every balance movement must
be backed by a ledger entry. Use immutable ledger records and derive or
reconcile balances from those records.

### 5.6 Technical reports and admin review

Responsibilities: - Accept a user technical interruption report within
24 hours - Preserve activity evidence - Place the session/commitment
into a pending-review state - Allow authorized admins to inspect
evidence - Record approve/reject decisions and reasons - Trigger a
single appropriate settlement after the decision

------------------------------------------------------------------------

## 6. Commitment rules to implement

Refer to `appLogic.md` for the full product rules. The implementation
must enforce these rules on the backend.

### 6.1 Creating a commitment

Required inputs: - Activity type (`running` only) - Scheduled date -
Scheduled start time - User timezone - Planned duration - Stake amount

Validation: - Stake must be at least ₹10. - User must have sufficient
available simulated funds. - No weekly commitment model in the MVP. -
User must explicitly accept the displayed rules before confirmation.

At creation: - Lock the stake in the simulated wallet ledger. -
Calculate and store the cancellation deadline (2 hours before start). -
Calculate and store the latest eligible start time (20 minutes after
scheduled start). - Store the timezone and canonical timestamps
consistently.

Use UTC timestamps in the database and preserve the IANA timezone
selected/known for the user's schedule. Do not rely on the server's
local timezone.

### 6.2 Cancellation

-   User can cancel up to 2 hours before scheduled start.
-   After the cutoff, user cancellation is not allowed.
-   A timely cancellation releases the locked simulated stake to the
    available balance.
-   A cancellation must be idempotent and cannot release funds twice.
-   No rescheduling or user-controlled pausing.

### 6.3 Start grace period

-   User must start no later than 20 minutes after scheduled start.
-   A start after the grace window does not qualify.
-   If the user does not start within the window and did not cancel in
    time, the commitment fails, subject to a valid technical issue
    review where applicable.

### 6.4 Duration

-   Minimum elapsed activity duration is 75% of planned duration.
-   Measure from the accepted session start to finish.
-   Short breaks are allowed.
-   Walking is allowed.
-   Do not subtract stationary time from elapsed duration in the MVP.
-   No fixed pace requirement.
-   No advanced suspicious-activity detection.

### 6.5 Distance

-   Minimum distance is **1 kilometre**.
-   Distance must be calculated from recorded GPS samples using a
    documented method.
-   Keep the distance threshold in a shared/backend configuration
    constant.
-   Display the 1 km requirement to the user before commitment
    confirmation.
-   Handle missing or poor-quality GPS data carefully; do not silently
    treat missing data as zero or automatically forfeit a commitment
    when a technical issue may have occurred.

### 6.6 Successful completion

A normal session is successful when: - It starts within the 20-minute
grace window. - It reaches at least 75% of planned elapsed duration. -
It records at least 1 km. - It has a valid recorded activity session.

On success: - Mark the activity and commitment successful/settled. -
Return the entire stake to available simulated funds. - Create one
ledger return entry.

### 6.7 Failure

A locked commitment is failed when the user: - Does not start within the
grace window, or - Finishes below 75% of planned elapsed duration, or -
Finishes below 1 km, provided the outcome is not subject to a pending
technical interruption review.

On failure: - Mark the commitment failed/settled. - Forfeit the full
stake. - Record the same full amount as a charity allocation. - Do not
deduct a platform fee or rewards allocation.

------------------------------------------------------------------------

## 7. GPS tracking and local recovery

GPS tracking is a core product capability. It must be implemented and
tested on real Android devices.

### 7.1 Data to capture

Each GPS sample should capture, where available: - Latitude -
Longitude - Device-recorded timestamp - Horizontal accuracy - Speed
reported by the location provider, if available - Activity/session
identifier - Sequence number or another reliable ordering mechanism

Do not collect more personal data than needed for the running activity.

### 7.2 Local persistence

-   Store GPS samples locally during the activity.
-   Use SQLite or another suitable local persistence layer.
-   Ensure samples survive ordinary navigation away from the tracking
    screen.
-   Batch and synchronize samples with the backend.
-   Use stable sample IDs or sequence numbers so retries do not create
    duplicate points.
-   Keep unsynchronized samples until the server confirms receipt.
-   Avoid relying solely on in-memory state.

### 7.3 Background tracking

-   Request foreground and background location permissions with clear
    explanations.
-   Implement platform-appropriate background tracking.
-   Use an Expo development build and the required native configuration.
-   Clearly handle permission denial and location services being
    disabled.
-   Show the user when tracking is active.
-   Test screen lock, app backgrounding, low battery, network loss, and
    process termination.

Do not promise guaranteed recovery after force-stop, operating-system
termination, device shutdown, or unavailable GPS. Preserve available
data and route genuine interruptions to review.

### 7.4 Synchronization

-   GPS data should be uploaded in batches.
-   The API must be idempotent for repeated batch uploads.
-   Server should acknowledge accepted sample IDs/sequences.
-   Client should retry failed batches safely.
-   Finalization should include any remaining unsynchronized samples.
-   Internet disconnection alone should not fail a session if GPS
    samples are safely recorded locally.

### 7.5 Distance calculation

Implement a documented GPS distance calculation using successive valid
coordinate samples. Consider location accuracy and reject obviously
unusable samples from distance calculation, but do not build a complex
anti-cheat engine.

The 1 km threshold should be tested with real-world walks/runs. Keep the
calculation implementation centralized and covered by unit tests.

------------------------------------------------------------------------

## 8. Technical interruption and manual review

Refer to `appLogic.md` Section 8.

Required behavior: - User can report an interruption within 24 hours. -
A reported technical interruption moves the activity to
`under_review`. - Do not automatically forfeit the stake while a timely
review is pending. - Preserve all recorded GPS samples and relevant
app/session events. - Provide a user-entered reason. - Admin can inspect
route, timestamps, duration, distance, last recorded sample, and
available logs. - Admin must approve/reject and provide a decision
reason. - Record admin identity and decision timestamp. - Settlement
occurs exactly once after the decision.

Do not implement AI review, automatic fraud flags, or a complicated
risk-scoring system.

------------------------------------------------------------------------

## 9. API direction

Use versioned REST endpoints, for example `/api/v1`.

Initial endpoint set:

### Authentication/profile

  Method   Endpoint             Purpose
  -------- -------------------- ---------------------------------
  GET      `/api/v1/users/me`   Current profile
  PATCH    `/api/v1/users/me`   Update permitted profile fields

Authentication provider endpoints may be handled by Supabase Auth SDK;
Express must verify access tokens.

### Simulated wallet

  -------------------------------------------------------------------------------
  Method                  Endpoint                        Purpose
  ----------------------- ------------------------------- -----------------------
  GET                     `/api/v1/wallet`                Balance summary

  GET                     `/api/v1/wallet/transactions`   Ledger history

  POST                    `/api/v1/wallet/demo-topups`    Add clearly labelled
                                                          simulated funds
  -------------------------------------------------------------------------------

The demo top-up endpoint must be development/demo-only or protected by
an explicit feature flag. It must never be mistaken for a real payment
endpoint.

### Commitments

  Method   Endpoint                           Purpose
  -------- ---------------------------------- ---------------------------------
  POST     `/api/v1/commitments`              Create commitment
  GET      `/api/v1/commitments`              List current user's commitments
  GET      `/api/v1/commitments/:id`          Get commitment
  POST     `/api/v1/commitments/:id/cancel`   Cancel before cutoff

### Activities

  ---------------------------------------------------------------------------------------
  Method                  Endpoint                                Purpose
  ----------------------- --------------------------------------- -----------------------
  POST                    `/api/v1/activities/start`              Start session

  POST                    `/api/v1/activities/:id/locations`      Upload GPS batch

  POST                    `/api/v1/activities/:id/finish`         Finish session

  GET                     `/api/v1/activities/:id`                Get activity

  POST                    `/api/v1/activities/:id/report-issue`   Report technical
                                                                  interruption
  ---------------------------------------------------------------------------------------

### Admin

  Method   Endpoint                               Purpose
  -------- -------------------------------------- -----------------------
  GET      `/api/v1/admin/reviews`                List pending reviews
  GET      `/api/v1/admin/reviews/:id`            View evidence
  POST     `/api/v1/admin/reviews/:id/decision`   Approve/reject review

All endpoints must enforce ownership and role authorization. Never trust
a user ID supplied by the client when the authenticated identity is
available in the verified token.

For operations that may be retried, especially start, finish,
cancellation, demo top-up, and settlement, use idempotency or unique
operation references.

Document request/response shapes and error codes in `docs/api.md`.

------------------------------------------------------------------------

## 10. Database model direction

Use Prisma with PostgreSQL. Finalize exact schema during implementation,
but include at least the following logical models:

-   `User`
-   `Commitment`
-   `ActivitySession`
-   `GpsPoint` or a suitably optimized GPS sample storage structure
-   `Wallet`
-   `WalletLedgerEntry`
-   `CharityAllocation`
-   `TechnicalIssueReport`
-   `AdminReview`

Important constraints: - Store monetary values as integer paise. - Use
foreign keys and indexes. - Ensure one settlement per commitment. -
Ensure a GPS sample/batch cannot be duplicated by retry. - Ensure a
cancellation cannot release funds twice. - Ensure a commitment cannot be
settled both successful and failed. - Preserve an audit trail for
financial and admin decisions. - Use database transactions for wallet
and commitment state changes.

Avoid storing a large GPS route as an unstructured JSON blob if it
prevents efficient batch ingestion, indexing, or review. Choose a
representation appropriate for expected MVP scale and document the
trade-offs.

------------------------------------------------------------------------

## 11. UI and brand direction

Use PACT's approved visual identity from `appLogic.md`.

### Colours

  Name                Hex
  ------------------- -----------
  Deep Forest Green   `#173F35`
  Warm Ivory          `#F2EBDD`
  Burnt Amber         `#D18A52`

### Visual language

Combine two approved directions: 1. Ivory-dominant, clean and premium.
2. Forest-green-dominant, bold and serious.

Use amber sparingly for key actions and highlights. Avoid generic
AI-startup gradients, neon colours, and excessive gamification.

### Primary mobile screens

1.  Onboarding and registration
2.  Home dashboard
3.  Create commitment
4.  Active running session
5.  Activity result
6.  Wallet and transaction history

Also implement the technical interruption reporting UI. Admin review is
a separate web interface.

All screens must be connected to real backend behavior. Do not leave
primary controls as decorative or nonfunctional mock buttons.

------------------------------------------------------------------------

## 12. Security and correctness requirements

-   Keep secrets in environment variables; provide `.env.example` with
    placeholders only.
-   Never ship Supabase service-role keys, database credentials, or
    backend secrets in the mobile bundle.
-   Verify auth tokens on the backend.
-   Enforce per-user record ownership.
-   Use admin-only authorization for review endpoints.
-   Validate all incoming payloads server-side.
-   Rate-limit sensitive endpoints where appropriate.
-   Use idempotency for financial and state-changing operations.
-   Use database transactions for settlement.
-   Store integer paise.
-   Maintain an auditable, append-only financial ledger.
-   Do not allow the client to submit its own successful outcome or
    balance.
-   Do not expose another user's GPS route or personal activity data.
-   Minimize location data retention and restrict access to it.
-   Do not claim that simulated funds have real monetary value.
-   Add tests for authorization, duplicate requests, state transitions,
    and settlement integrity.

This is a prototype with simulated funds. Do not integrate real payment
rails or accept real user funds. A future real-money model requires
specialist legal, regulatory, tax, and payment-system review in India.

------------------------------------------------------------------------

## 13. Testing and acceptance criteria

Do not call a feature complete merely because its screen renders. It is
complete when its core behavior is tested.

### Commitment tests

-   User can create a running commitment with at least ₹10 stake.
-   User cannot create a commitment without sufficient simulated funds.
-   No default wallet balance is created for a new user.
-   Demo top-up adds simulated funds and creates a ledger entry.
-   Cancellation succeeds before the two-hour cutoff.
-   Cancellation fails after the cutoff.
-   Cancellation cannot release funds twice.
-   Latest eligible start time is scheduled start plus 20 minutes.

### Activity tests

-   Start within the grace window is accepted.
-   Start after the grace window is not eligible.
-   75% duration threshold is calculated correctly.
-   1 km threshold is applied.
-   Walking is permitted.
-   Short breaks count toward elapsed time.
-   GPS samples are saved locally and synchronized.
-   Repeated GPS batch uploads do not duplicate samples.
-   Network loss does not discard locally stored samples.
-   App backgrounding and screen lock are tested on physical Android
    devices.

### Settlement tests

-   Successful commitment returns the full stake exactly once.
-   Failed commitment forfeits the full stake exactly once.
-   Charity allocation equals 100% of forfeited amount.
-   No platform fee or rewards allocation is created.
-   Duplicate finish/settlement requests cannot create duplicate
    returns.
-   Concurrent requests cannot settle a commitment twice.
-   Failed database transactions do not leave partial financial state.

### Technical review tests

-   User can report a technical issue within 24 hours.
-   A pending review does not automatically forfeit the stake.
-   Admin-only endpoints reject ordinary users.
-   Admin decision requires a reason.
-   Review decision is auditable.
-   Approved/rejected review settles the commitment only once.

### Pilot readiness

Before a small user pilot: - Test on multiple physical Android
devices. - Test GPS accuracy outdoors. - Test background location and
battery impact. - Test app crash/relaunch and local data recovery. -
Test poor/no network conditions. - Test timezone and daylight-saving
edge cases where relevant. - Test the complete commitment-to-settlement
flow.

------------------------------------------------------------------------

## 14. Development workflow and expectations

Work in small, verifiable phases.

For each phase: 1. State the goal and files to be created/changed. 2.
Implement the smallest complete slice. 3. Explain any dependencies and
setup commands. 4. Add/update tests. 5. Run type checking, linting, and
relevant tests. 6. Report what works, what remains, and any known
limitations. 7. Update `appLogic.md` only when an approved product rule
changes. 8. Update technical documentation as implementation details
become real.

Do not: - Build all screens before connecting the backend. - Put
business rules only in UI code. - Add unapproved features. - introduce
microservices or unnecessary infrastructure. - fake GPS or financial
outcomes in the final integrated flow. - mark an untested feature as
complete. - silently change product rules to make implementation easier.

### Recommended implementation order

1.  Repository, tooling, environment, and shared TypeScript setup.
2.  PostgreSQL, Prisma schema, migrations, and seed/demo setup.
3.  Authentication and user profile.
4.  Simulated wallet, ledger, and demo top-up.
5.  Commitment creation, scheduling, cancellation, and state
    transitions.
6.  GPS tracking, local SQLite persistence, and synchronization.
7.  Activity completion and outcome calculation.
8.  Atomic settlement.
9.  Technical interruption reporting and manual admin review.
10. User dashboard, history, and UI polish.
11. End-to-end testing and Android pilot build.

------------------------------------------------------------------------

## 15. First task when starting implementation

Do not immediately generate the entire application.

Start by:

1.  Reading `appLogic.md` and this `prompt.md` fully.
2.  Summarizing the agreed product rules and technical stack.
3.  Identifying any conflicts, ambiguities, or missing
    implementation-critical decisions.
4.  Proposing the initial repository setup and exact dependency choices,
    checking current stable compatibility before installation.
5.  Producing a short implementation plan for Phase 1.
6.  Waiting for approval before making large architectural changes.

The first deliverable should be a clean, runnable monorepo skeleton
with: - Expo React Native Android app - Express TypeScript backend -
Prisma connected to PostgreSQL - Shared TypeScript package - Environment
variable examples - Basic health-check endpoint - Basic app launch
screen - Initial lint/type-check/test scripts - Setup instructions in
`README.md`

Do not begin real-money functionality. The MVP uses simulated funds
only.

------------------------------------------------------------------------

## 16. Definition of MVP success

The MVP is ready for a controlled pilot when a user can:

1.  Register and log in.
2.  Add simulated funds to their wallet (with no default balance).
3.  Create a running commitment of at least ₹10.
4.  See and understand the cancellation deadline, 20-minute start grace,
    75% duration rule, and 1 km minimum.
5.  Cancel before the cutoff and receive the simulated stake back.
6.  Start a GPS-tracked run within the allowed window.
7.  Record GPS data locally and synchronize it.
8.  Finish a qualifying run and receive the full simulated stake back.
9.  Fail a locked commitment and see the full simulated stake recorded
    as forfeited and allocated to charity.
10. Report a technical interruption and have the commitment held for
    manual review.
11. See their wallet ledger and activity history.

The system must prevent duplicate financial settlement and must not
treat a pending technical review as an ordinary failure.

**Build the smallest reliable version of this complete loop.**
