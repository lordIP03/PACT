/**
 * PACT — Database Seed Script
 *
 * Creates:
 *  - One demo admin user (Supabase Auth ID must exist OR we use a placeholder UUID)
 *  - Verifies all tables are accessible
 *
 * Usage:
 *   cd backend
 *   npx ts-node --project tsconfig.json -e "require('./src/config/seed').seed()"
 *
 *   Or via npm script:
 *   npm run db:seed --workspace=backend
 *
 * NOTE: This script uses a placeholder supabaseId. In a real setup, first create
 * the admin user in Supabase Auth and paste their UUID here (or use env var).
 */

import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEMO_ADMIN_SUPABASE_ID =
  process.env.SEED_ADMIN_SUPABASE_ID ?? '00000000-0000-0000-0000-000000000001';
const DEMO_ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@pact.app';
const DEMO_ADMIN_NAME = process.env.SEED_ADMIN_NAME ?? 'PACT Admin';

async function seed() {
  console.log('🌱  Starting PACT seed...\n');

  // ── 1. Upsert the demo admin user ─────────────────────────────────────────
  // First check if a user with this email already exists (placeholder row from first seed)
  const existingByEmail = await prisma.user.findUnique({ where: { email: DEMO_ADMIN_EMAIL } });
  let admin;

  if (existingByEmail && existingByEmail.supabaseId !== DEMO_ADMIN_SUPABASE_ID) {
    // Update the placeholder row to the real Supabase Auth UUID
    admin = await prisma.user.update({
      where: { email: DEMO_ADMIN_EMAIL },
      data: { supabaseId: DEMO_ADMIN_SUPABASE_ID, isAdmin: true, name: DEMO_ADMIN_NAME },
    });
    console.log(`✅  Admin user updated to real Supabase ID: ${admin.email}  (id: ${admin.id})`);
  } else {
    admin = await prisma.user.upsert({
      where: { supabaseId: DEMO_ADMIN_SUPABASE_ID },
      update: { isAdmin: true, name: DEMO_ADMIN_NAME },
      create: {
        supabaseId: DEMO_ADMIN_SUPABASE_ID,
        email: DEMO_ADMIN_EMAIL,
        name: DEMO_ADMIN_NAME,
        isAdmin: true,
      },
    });
    console.log(`✅  Admin user upserted:  ${admin.email}  (id: ${admin.id})`);
  }

  // ── 2. Create a wallet for the admin (idempotent) ─────────────────────────
  await prisma.wallet.upsert({
    where: { userId: admin.id },
    update: {},
    create: { userId: admin.id },
  });
  console.log(`✅  Admin wallet ensured`);

  // ── 3. Verify table counts ─────────────────────────────────────────────────
  const counts = {
    users: await prisma.user.count(),
    wallets: await prisma.wallet.count(),
    commitments: await prisma.commitment.count(),
    activitySessions: await prisma.activitySession.count(),
    gpsPoints: await prisma.gpsPoint.count(),
    walletLedgerEntries: await prisma.walletLedgerEntry.count(),
    charityAllocations: await prisma.charityAllocation.count(),
    technicalIssueReports: await prisma.technicalIssueReport.count(),
    adminReviews: await prisma.adminReview.count(),
  };

  console.log('\n📊  Table row counts:');
  for (const [table, count] of Object.entries(counts)) {
    console.log(`    ${table.padEnd(25)} ${count}`);
  }

  console.log('\n🎉  Seed complete!\n');
  console.log('Next steps:');
  console.log(
    '  1. Create the admin user in Supabase Auth (dashboard or CLI)',
  );
  console.log(
    '  2. Set SEED_ADMIN_SUPABASE_ID in .env to the real Supabase Auth UUID',
  );
  console.log('  3. Re-run seed to link the real Supabase Auth user\n');
}

seed()
  .catch((e) => {
    console.error('❌  Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
