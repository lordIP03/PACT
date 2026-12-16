# PACT

> **Your word. Your commitment. Your money.**

PACT is a financial-accountability and habit-building app. Users commit a simulated stake to completing a running activity. If they succeed, the full stake is returned. If they fail, it is recorded as a charitable donation.

**MVP uses simulated funds only. No real money is processed.**

---

## Repository structure

```
PACT/
├── apps/
│   ├── mobile/     # React Native (Expo) — Android first
│   └── admin/      # Next.js internal review dashboard
├── backend/        # Express + TypeScript REST API
├── packages/
│   └── shared/     # Shared TypeScript types, constants, validation
├── prisma/         # Prisma schema and migrations
└── docs/           # Product and technical documentation
```

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | ≥ 20 |
| npm | ≥ 10 |
| PostgreSQL | 15+ (via Supabase recommended) |
| Android Studio | Latest stable |
| Expo CLI | via `npx expo` |

## Setup

### 1. Clone and install

```bash
git clone <repo-url>
cd PACT
npm ci
npm run build --workspace=packages/shared
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env with your Supabase DATABASE_URL and keys
```

### 3. Set up the database

```bash
# Generate Prisma client
npm run db:generate --workspace=backend

# Run migrations (requires DATABASE_URL in .env)
npm run db:migrate --workspace=backend
```

### 4. Start the backend

```bash
npm run backend
# → http://localhost:4000
# → Health check: GET http://localhost:4000/api/v1/health
```

### 5. Start the mobile app

```bash
npm run mobile
# Requires Expo development build for GPS functionality
# Do NOT use Expo Go for GPS testing
```

### 6. Start the admin dashboard

```bash
npm run admin
# → http://localhost:3001
```

## Development rules

- **Backend is authoritative** for all commitment deadlines, settlements, and ledger changes.
- **Never** expose `SUPABASE_SERVICE_ROLE_KEY` or database credentials in the mobile bundle.
- **All monetary values** are stored as integer paise (1 INR = 100 paise).
- **Demo top-up** is simulated only — never real money.
- Every balance change must have a corresponding immutable `WalletLedgerEntry`.

## Verification

Use an isolated Supabase test project with Auth, the migrated PostgreSQL database,
and demo top-ups enabled. The integration tests create users, commitments, and
simulated ledger records that remain in the test project.

```bash
npm run typecheck
npm run lint
npm test --workspace=apps/mobile
npm test --workspace=backend -- --runInBand
npm run build --workspace=backend
npm run build --workspace=apps/admin
cd apps/mobile
npx expo install --check
npx expo export --platform android --output-dir dist/android-check
```

The Android export checks the JavaScript bundle and Hermes bytecode.
See [the pilot checklist](docs/pilotChecklist.md) for APK and physical device checks.

## Implementation phases

| Phase | Description | Status |
|---|---|---|
| 1 | Monorepo skeleton, Prisma schema, shared types | ✅ Done |
| 2 | PostgreSQL migrations + seed | ✅ Done |
| 3 | Authentication (Supabase Auth) | ✅ Done |
| 4 | Simulated wallet + ledger + demo top-up | ✅ Done |
| 5 | Commitment creation, scheduling, cancellation | ✅ Done |
| 6 | GPS tracking, SQLite, synchronization | ✅ Done |
| 7 | Activity completion + outcome calculation | ✅ Done |
| 8 | Atomic settlement engine | ✅ Done |
| 9 | Technical interruption + admin review | ✅ Done |
| 10 | Dashboard, history, UI polish | ✅ Done |
| 11 | End-to-end testing and Android pilot | In progress · automated checks implemented, physical device QA pending |

## Brand colours

| Name | Hex |
|---|---|
| Deep Forest Green | `#173F35` |
| Warm Ivory | `#F2EBDD` |
| Burnt Amber | `#D18A52` |

## License

Proprietary — not for redistribution.
