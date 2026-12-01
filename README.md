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
npm install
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

## Implementation phases

| Phase | Description | Status |
|---|---|---|
| 1 | Monorepo skeleton, Prisma schema, shared types | ✅ Done |
| 2 | PostgreSQL migrations + seed | 🔜 Next |
| 3 | Authentication (Supabase Auth) | 🔜 |
| 4 | Simulated wallet + ledger + demo top-up | 🔜 |
| 5 | Commitment creation, scheduling, cancellation | 🔜 |
| 6 | GPS tracking, SQLite, synchronization | 🔜 |
| 7 | Activity completion + outcome calculation | 🔜 |
| 8 | Atomic settlement engine | 🔜 |
| 9 | Technical interruption + admin review | 🔜 |
| 10 | Dashboard, history, UI polish | 🔜 |
| 11 | End-to-end testing, Android pilot build | 🔜 |

## Brand colours

| Name | Hex |
|---|---|
| Deep Forest Green | `#173F35` |
| Warm Ivory | `#F2EBDD` |
| Burnt Amber | `#D18A52` |

## License

Proprietary — not for redistribution.
