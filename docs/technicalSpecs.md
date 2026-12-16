# PACT Technical Specifications

## 1. Monetary Representation & Ledger
- All monetary values are stored and computed in **integer paise** (`1 INR = 100 paise`) to eliminate floating-point rounding errors.
- Wallet balances are **derived** dynamically from immutable `wallet_ledger_entries` rows (`demo_topup`, `commitment_lock`, `commitment_return`, `commitment_forfeiture`, `cancellation_release`).
- Concurrent wallet mutations are serialized via PostgreSQL row-level locking (`SELECT ... FOR UPDATE` on `wallets`) and protected by `UNIQUE(reference_id)` idempotency constraints.

## 2. GPS Storage & Distance Calculation
- **Storage structure:** GPS samples are stored as normalized rows in `gps_points` with `UNIQUE(activity_session_id, sequence_number)` rather than an unstructured JSON blob. This supports efficient incremental batch ingestion (`createMany` with `skipDuplicates`), exact sequence ordering, and fast `lastPoint` inspection for manual admin review without rewriting large route blobs.
- **Trade-off:** Higher row count compared to a single JSONB column, which is ideal for MVP scale and keeps batch uploads idempotent and indexable by `(activity_session_id, sequence_number)`.
- **Local mobile buffer:** `apps/mobile/storage/gpsDatabase.ts` buffers GPS samples in SQLite (`local_gps_points`) with `synced = 0` before network upload, marking points `synced = 1` only after server acknowledgment.
- **Final upload:** Finish and issue reporting wait for pending GPS writes, then sync the queue in batches of up to 100. Every sequence must be acknowledged as accepted or already stored for the same session. A failed upload leaves the unconfirmed batch queued and the action available for retry. The backend still supports inline final samples.
- **Distance formula:** `backend/src/utils/gpsDistance.ts` orders samples by `sequenceNumber`, excludes samples whose `accuracyMeters > 50` (configurable via `GPS_RULES.MAX_ACCEPTABLE_ACCURACY_METERS`), and sums great-circle distances between consecutive valid points using the **Haversine** formula (`R = 6,371,000 m`).
- **Missing/poor GPS handling:** If elapsed duration meets the 75% threshold but fewer than 2 usable GPS samples exist, the session transitions to `interrupted` rather than `failed`, preventing silent forfeiture on genuine GPS/device issues.

## 3. Settlement and review
- The no-show job considers up to 50 expired commitments per tick, oldest first. It locks the commitment and session before rechecking eligibility. Busy rows are skipped for a later tick.
- The server uses an existing tracking stop or finish timestamp for the 24-hour reporting deadline. Submitting a later timestamp cannot extend a recorded incident's deadline.
- The implementation and acceptance tests retain the existing 1 km threshold, ₹10 minimum stake, and zero starting balance specified in `prompt.md` §2. The earlier `appLogic.md` §15 lists those decisions as open.
