# PACT --- App Logic & MVP Product Specification

**Document:** `appLogic.md`\
**Product:** PACT\
**Version:** 0.1 --- Working MVP specification\
**Status:** Core product direction agreed; some implementation
thresholds remain to be finalized.

> **Working tagline:** Your word. Your commitment. Your money.

------------------------------------------------------------------------

## 1. Product overview

PACT is a financial-accountability and habit-building app. A user makes
a commitment to complete a specific activity and puts a predefined
amount of their own money at stake.

-   If the user successfully completes the commitment, the committed
    amount is returned/unlocked in full.
-   If the user fails to complete a locked commitment, the full
    committed amount is forfeited and allocated to charity.
-   The initial MVP focuses only on **running**.
-   The MVP uses **simulated money only**. No real deposits,
    withdrawals, forfeitures, or charitable transfers are processed.

PACT is not intended to be a conventional fitness tracker. Its central
mechanism is creating meaningful accountability around activities people
otherwise postpone.

### Core hypothesis

**Does having money at stake improve people's consistency in completing
activities?**

The MVP should validate this hypothesis before expanding into other
activities or adding complex features.

------------------------------------------------------------------------

## 2. Product principles

1.  **Accountability, not punishment.** PACT should encourage users to
    keep commitments without penalizing them for circumstances outside
    their control.
2.  **Simple first release.** Avoid features and rules that are not
    essential to testing the core mechanism.
3.  **Transparent rules.** Users must see the commitment conditions,
    cancellation deadline, stake, and success criteria before
    confirming.
4.  **No rewards marketplace in the MVP.** Successful users simply get
    their own committed money back.
5.  **No platform fee in the MVP.** The full amount forfeited is
    allocated to charity.
6.  **Technical failures are handled fairly.** A genuine app/device
    problem must not automatically cause forfeiture.
7.  **No advanced fraud detection in the MVP.** Collect basic activity
    data, but do not build an elaborate suspicious-activity scoring
    system.

------------------------------------------------------------------------

## 3. Scope

### 3.1 Included in MVP

-   User registration and profile
-   Running commitments
-   Per-activity financial commitments
-   Commitment scheduling
-   Cancellation before a fixed cutoff
-   GPS activity tracking from start to finish
-   Basic activity metrics
-   Automatic success/failure determination using agreed rules
-   Simulated wallet and transaction ledger
-   Charity allocation records for forfeited simulated funds
-   Technical interruption reporting
-   Manual admin review of disputed technical interruptions
-   Home dashboard and activity history

### 3.2 Explicitly excluded from MVP

-   Weekly commitment model (planned for a future version)
-   Gym, studying, reading, meditation, or other activity types
-   Gift cards, vouchers, reward points, or rewards marketplace
-   Platform fee or revenue deduction from forfeitures
-   Real-money payments, deposits, or withdrawals
-   Social networking, leaderboards, or community challenges
-   AI coach or AI-based activity assessment
-   Advanced fraud detection or automatic suspicious-activity flags
-   User-controlled pausing or rescheduling of commitments
-   Automated dispute adjudication

------------------------------------------------------------------------

## 4. Commitment model

### 4.1 MVP model: per activity

Each running session is an independent commitment with its own stake and
outcome.

Example: - User schedules five runs in a week. - User commits ₹50 to
each run. - Each run is settled independently. - Completing four runs
and missing one means four commitments are returned and one is
forfeited; one failure does not invalidate the other four.

### 4.2 Future model: weekly commitments

The product should eventually support both: - Per-activity commitments -
Weekly commitments against a weekly activity target

Only per-activity commitments are included in the MVP. The data model
should avoid unnecessarily blocking the future weekly model, but should
not implement it now.

### 4.3 Commitment fields

A running commitment should capture: - User - Activity type (`running`
in MVP) - Scheduled date - Scheduled start time and timezone - Planned
duration - Stake amount - Cancellation deadline - Grace-window end
time - Commitment status - Creation timestamp - Confirmation/acceptance
of the rules

A commitment's conditions should be fixed once its cancellation cutoff
has passed.

------------------------------------------------------------------------

## 5. Financial logic

### 5.1 Success

If a user completes the commitment: - 100% of that commitment's stake is
returned/unlocked. - No fee is deducted. - No rewards points or vouchers
are issued.

### 5.2 Failure

If a user fails a locked commitment: - 100% of the stake is forfeited. -
100% of the forfeited amount is recorded as allocated to charity. - No
platform fee is deducted. - No portion is set aside for rewards.

### 5.3 Cancellation

-   A user may cancel an upcoming commitment up to the fixed
    cancellation cutoff.
-   A cancelled commitment is not treated as a failed commitment.
-   The simulated stake is released/returned to the user's available
    virtual balance.
-   Once the cutoff has passed, the commitment is locked and cannot be
    cancelled by the user.

**Proposed cutoff:** 2 hours before scheduled start. This was
recommended and accepted as the working rule; retain it as a
configurable product constant.

### 5.4 Wallet and ledger

For the prototype, use a simulated wallet. Do not process real money.

The wallet should distinguish at least: - Available virtual balance -
Amount committed/locked - Amount returned/unlocked - Amount forfeited -
Cumulative simulated charity allocation

Every balance change must have a corresponding immutable
transaction/ledger entry. Do not rely only on editing a single balance
number.

Example ledger: \| Event \| Available balance effect \| Commitment
effect \| \|---\|---:\|---\| \| Create ₹50 commitment \| -₹50 \| ₹50
locked \| \| Successful completion \| +₹50 \| Commitment returned \| \|
Failure \| ₹0 \| ₹50 forfeited and charity allocation recorded \| \|
Timely cancellation \| +₹50 \| Commitment released \|

The exact implementation of the ledger and balance reconciliation will
be defined during technical design.

### 5.5 Future commercial model --- not MVP

An earlier long-term concept discussed allocating forfeitures as: -
5--7% platform fee - 40% rewards/vouchers - Remaining amount to charity

This allocation is **not part of the MVP and is superseded for the MVP
by the 100% charity rule**. Rewards are excluded. Any future
monetization or rewards allocation requires a separate product decision
and transparent user-facing terms.

------------------------------------------------------------------------

## 6. Scheduling and cancellation rules

### 6.1 Start grace window

A user may start the activity up to **20 minutes after** the scheduled
start time.

Example: - Scheduled start: 5:30 AM - Earliest eligible start: according
to the scheduled time - Latest eligible start: 5:50 AM - Starting after
5:50 AM does not meet the commitment's start-time condition.

The 20-minute window is the agreed MVP setting. It should be
configurable centrally rather than hard-coded throughout the app.

### 6.2 Cancellation cutoff

The working rule is that users may cancel up to **2 hours before** the
scheduled start.

Example: - Scheduled start: 5:30 AM - Cancellation deadline: 3:30 AM -
After 3:30 AM, the commitment is locked.

No pausing or rescheduling is allowed in the MVP.

### 6.3 No-show

If the user does not start within the allowed start window and has not
cancelled before the cutoff, the commitment is failed and the stake is
forfeited, subject to the technical-failure process where applicable.

------------------------------------------------------------------------

## 7. Activity duration and completion rules

### 7.1 Planned and minimum duration

A user chooses a planned activity duration when creating the commitment.

A successful activity must reach at least **75% of the planned
duration**, measured as elapsed time from Start to Finish.

Examples:

    Planned duration   Minimum elapsed duration
  ------------------ --------------------------
          30 minutes               22.5 minutes
          45 minutes              33.75 minutes
          60 minutes                 45 minutes
          90 minutes               67.5 minutes

The UI may round displayed values sensibly, but the backend should use a
consistent calculation and avoid ambiguous rounding.

### 7.2 Elapsed duration

-   The activity timer starts when the user starts the run in PACT.
-   It ends when the user finishes the run in PACT.
-   Duration is measured from start to finish.
-   Short breaks are permitted.
-   Walking is permitted.
-   Stationary breaks are not automatically subtracted from elapsed
    duration.
-   The MVP does not enforce a specific athletic pace or performance
    level.

### 7.3 Activity metrics

Record: - Start timestamp - Finish timestamp - Elapsed duration - Total
distance - Average speed - GPS route/coordinate samples with timestamps

### 7.4 GPS validation approach

Use basic GPS-tracked activity data to establish that an activity was
recorded. The MVP should not implement: - Advanced suspicious-activity
detection - AI activity classification - Automatic fraud scoring -
Complex stationary-time penalties - Elaborate spoofing detection

Distance and average speed are recorded as activity metrics. A fixed
minimum distance requirement has **not** been finalized. Do not silently
introduce one.

------------------------------------------------------------------------

## 8. Technical interruption and dispute handling

This part needs careful implementation because a genuine technical issue
should not automatically cost the user their commitment.

### 8.1 Activity states

Normal activity states: - `scheduled` - `in_progress` - `completed`
(activity data captured; outcome pending or determined) - `successful` -
`failed` - `cancelled`

Technical interruption/review states: - `interrupted` - `under_review` -
`approved` - `rejected`

The final state model should avoid contradictory overlapping states;
implementation may use separate activity status and review status
fields.

### 8.2 User reporting

If tracking stops unexpectedly or the app crashes: - The user can
flag/report a technical interruption after reopening the app. - The user
must flag the issue within **24 hours**. - The session enters
`under_review`. - The commitment must not be automatically forfeited
while a timely review is pending.

### 8.3 Evidence collected

Collect and preserve, where available: - Session start timestamp - GPS
coordinate samples and their timestamps - Last recorded GPS point and
timestamp - Elapsed duration before interruption - Distance recorded
before interruption - App lifecycle events (for example, crash or
unexpected termination information) - Tracking interruption timestamp,
if available - User's reported interruption reason

### 8.4 Local buffering and connectivity

-   GPS data should be buffered locally on the device while the activity
    is in progress.
-   Temporary loss of internet should not automatically stop GPS
    tracking or fail the activity.
-   Locally buffered data should synchronize when connectivity returns.
-   Internet loss and GPS loss are different conditions and should not
    be treated as interchangeable.

### 8.5 Technical recovery vs user pause

There is no user-controlled pause/resume feature in the MVP.

If the app crashes, PACT may attempt to recover the same session using
locally stored data. This is technical recovery, not permission for the
user to pause and resume an activity at will.

### 8.6 Manual admin review

For the MVP: - Technical interruption claims are reviewed manually by
the PACT team. - Provide a basic internal admin screen showing the
commitment, reported issue, route, timestamps, duration, distance, last
GPS sample, and available technical logs. - Admin can approve or reject
the claim. - Admin must record a reason for the decision. - Preserve the
original activity data and review history. - No AI or automated dispute
adjudication is required.

If sufficient evidence establishes that the user met the 75% duration
requirement and the activity conditions, approve the commitment and
return the stake.

If evidence is insufficient, the admin reviews the available evidence
and records a reasoned decision. Do not design an automatic forfeiture
merely because the app failed to collect data.

### 8.7 Technical review workflow

1.  User starts activity.
2.  PACT records GPS and timestamps.
3.  Tracking unexpectedly stops or app crashes.
4.  User reopens PACT and flags the activity within 24 hours.
5.  PACT preserves available records and marks the activity
    `under_review`.
6.  Admin examines evidence.
7.  Admin approves or rejects with a recorded reason.
8.  The financial ledger is settled according to the review outcome.

------------------------------------------------------------------------

## 9. Main user journeys and screens

The MVP has six primary user-facing screens and a basic admin review
interface.

### 9.1 Onboarding and registration

-   Create account
-   Basic user profile
-   Explain how commitments and forfeitures work
-   Explain activity verification and cancellation rules
-   Obtain necessary location permissions with clear context

### 9.2 Home dashboard

Show: - Next scheduled commitment - Current and upcoming commitments -
Amount currently committed - Available simulated balance - Completed
activities - Basic consistency/streak information, if included without
adding complex gamification

### 9.3 Create commitment

User selects: - Activity (running only) - Date - Start time - Planned
duration - Stake amount

Before confirmation, clearly display: - Latest eligible start time -
Minimum required duration (75%) - Cancellation deadline - What success
means - What failure means - Charity forfeiture rule

### 9.4 Active activity

Show: - GPS route/map - Elapsed timer - Distance - Average speed -
Finish button

### 9.5 Activity result

Show: - Activity result/status - Start and finish times - Elapsed
duration - Distance and average speed - Amount returned or forfeited -
If interrupted: report issue and review status

### 9.6 Wallet and history

Show: - Available simulated balance - Locked/committed amount - Returned
amount - Forfeited amount - Cumulative simulated charity allocation -
Transaction history

### 9.7 Admin review interface

Show: - List of activities under review - User and commitment details -
GPS route and recorded metrics - Interruption evidence/logs - User's
explanation - Approve/reject controls - Mandatory decision reason -
Review audit history

------------------------------------------------------------------------

## 10. Initial architecture --- logical components

The technical stack is not selected yet. The system should contain these
logical components:

1.  **Mobile application:** onboarding, commitments, GPS tracking,
    activity display, wallet display.
2.  **Backend API:** authentication, authorization, business rules,
    persistence.
3.  **Commitment engine:** scheduling, cancellation cutoff, start grace
    window, commitment states.
4.  **Activity engine:** GPS session ingestion, timestamps, duration and
    distance calculation.
5.  **Outcome/settlement engine:** determine success/failure and create
    corresponding ledger entries.
6.  **Wallet ledger:** record simulated commitments, returns,
    forfeitures and charity allocations.
7.  **Dispute management:** technical interruption reports and manual
    admin review.
8.  **Database:** users, commitments, activity sessions, GPS samples,
    ledger entries, charity allocations and reviews.

The backend must be authoritative for commitment deadlines, outcome
rules, and financial ledger entries. The mobile client must not be able
to directly edit a settled balance or fabricate a successful settlement.

------------------------------------------------------------------------

## 11. Suggested core data entities

These are logical entities, not a finalized database schema.

### User

-   `id`
-   `name`
-   `email` or authentication identifier
-   `created_at`

### Commitment

-   `id`
-   `user_id`
-   `activity_type`
-   `scheduled_start_at`
-   `timezone`
-   `planned_duration_seconds`
-   `stake_amount`
-   `cancellation_deadline_at`
-   `latest_start_at`
-   `status`
-   `created_at`
-   `confirmed_at`

### ActivitySession

-   `id`
-   `commitment_id`
-   `started_at`
-   `finished_at`
-   `elapsed_duration_seconds`
-   `distance_meters`
-   `average_speed`
-   `route_data_reference`
-   `tracking_status`
-   `outcome`

### GPSPoint

-   `id`
-   `activity_session_id`
-   `latitude`
-   `longitude`
-   `recorded_at`
-   `accuracy` (if available)

### WalletLedgerEntry

-   `id`
-   `user_id`
-   `commitment_id`
-   `entry_type` (commit, return, forfeiture, cancellation release,
    etc.)
-   `amount`
-   `created_at`
-   `reference_id`
-   `description`

### CharityAllocation

-   `id`
-   `commitment_id`
-   `amount`
-   `status`
-   `created_at`
-   `settled_at` (if applicable)

### TechnicalIssueReport

-   `id`
-   `activity_session_id`
-   `user_id`
-   `reported_at`
-   `reason`
-   `evidence_references`
-   `review_status`

### AdminReview

-   `id`
-   `technical_issue_report_id`
-   `admin_id`
-   `decision`
-   `decision_reason`
-   `reviewed_at`

Use an auditable ledger rather than treating wallet balance as a freely
editable field. Balance should be derived or reconciled from ledger
entries.

------------------------------------------------------------------------

## 12. Brand identity

### Name and positioning

**PACT**

**Tagline:** Your word. Your commitment. Your money.

Brand personality: - Premium - Disciplined - Mature - Confident -
Human - Not overly gamified

### Brand colours

  -----------------------------------------------------------------------
  Colour                  Hex                     Intended use
  ----------------------- ----------------------- -----------------------
  Deep Forest Green       `#173F35`               Primary brand colour,
                                                  dark surfaces, strong
                                                  calls to action

  Warm Ivory              `#F2EBDD`               Main background, clean
                                                  layouts, onboarding

  Burnt Amber             `#D18A52`               Sparing accent for
                                                  actions and highlights
  -----------------------------------------------------------------------

### Visual direction

The user prefers a combination of two visual directions:

1.  **Ivory-dominant:** clean, premium, spacious; ideal for website,
    onboarding, and general app screens.
2.  **Forest-dominant:** bold, serious, high contrast; ideal for
    dashboards, commitment screens, campaigns, and impactful messaging.

Working colour proportions: - Website: approximately 70% ivory, 25%
forest green, 5% amber. - App: approximately 60% ivory, 35% forest
green, 5% amber. - Marketing: forest green and amber may take a more
prominent role.

Avoid generic startup gradients, neon colours, and excessive
gamification.

------------------------------------------------------------------------

## 13. MVP validation

The MVP should test whether financial commitment improves
follow-through.

A small initial experiment could involve 30--50 participants over two
weeks.

Potential comparison: - Group A: normal running reminders/habit
tracking. - Group B: same basic experience with a simulated per-run
financial commitment.

Measure: - Commitment creation rate - Scheduled activity completion
rate - Number of completed runs per user - Week-two retention -
Willingness to use real-money commitments in a future compliant product

The primary success metric should be the change in completed activities,
not downloads or registrations.

------------------------------------------------------------------------

## 14. Development milestones

1.  Finalize PRD and remaining product decisions.
2.  Select mobile, backend, database, and mapping/GPS technologies.
3.  Design database schema and API contracts.
4.  Implement authentication and user profiles.
5.  Implement commitment creation, scheduling, and cancellation.
6.  Implement simulated wallet and auditable ledger.
7.  Implement GPS tracking and activity recording.
8.  Implement success/failure calculation and settlement.
9.  Implement technical interruption reporting and admin review.
10. Build dashboard, history, and final UI.
11. Test edge cases and run a small pilot.

------------------------------------------------------------------------

## 15. Open decisions and assumptions

The following have not yet been fully finalized. Keep them visible
rather than silently inventing product rules.

  -----------------------------------------------------------------------
  Item                                Current position
  ----------------------------------- -----------------------------------
  Minimum stake                       Not finalized; ₹10 was suggested as
                                      a starting point

  Starting virtual balance            ₹500 was suggested for prototype
                                      testing

  Minimum running distance            Not finalized; no fixed distance
                                      requirement should be added without
                                      a decision

  Cancellation cutoff                 2 hours before start; working rule
                                      accepted

  Start grace period                  20 minutes

  Minimum duration                    75% of planned elapsed duration

  Exact rounding for fractional       Needs implementation decision
  minutes                             

  GPS accuracy/point sampling policy  Technical design decision

  What counts as sufficient movement  Keep basic for MVP; define during
  evidence                            GPS implementation

  Technical review turnaround         Manual review; no fixed SLA agreed

  Charity recipient and transfer      Not finalized; simulated accounting
  process                             only in prototype

  Actual real-money legal/payment     Requires specialist legal and
  structure                           payment review before launch
  -----------------------------------------------------------------------

### Important product/legal caution

Real-money commitments, holding balances, forfeiture, and charitable
transfers can raise regulatory, payment-system, consumer-protection,
tax, and other legal questions in India. A virtual wallet in a prototype
is not a substitute for legal review. Do not accept real user funds
until the model and payment arrangements have been reviewed and approved
by qualified specialists.

------------------------------------------------------------------------

## 16. Product summary

PACT MVP is a running-focused accountability app built around a simple
exchange:

**Make a commitment → Put money at stake → Complete the activity → Get
your money back.**

If the user fails after the commitment is locked, the full forfeited
amount is allocated to charity.

The MVP deliberately avoids rewards, platform fees, weekly commitments,
social features, AI, advanced fraud detection, pausing, and
rescheduling.

The first goal is not to build a large fitness platform. It is to prove
that PACT's commitment mechanism helps people show up consistently.
