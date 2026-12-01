import request from 'supertest';
import { LedgerEntryType } from '@prisma/client';
import app from '../src/server';
import { prisma } from '../src/config/prisma';
import { env } from '../src/config/env';
import { calculateWalletSummary } from '../src/modules/wallet/wallet.service';

const TEST_EMAIL = `wallet-test+${Date.now()}@pact-test.dev`;
const TEST_PASSWORD = 'TestPass123!';

describe('calculateWalletSummary (unit)', () => {
  it('derives available, locked, returned, forfeited, and charity balances from ledger entries', () => {
    const summary = calculateWalletSummary([
      { entryType: LedgerEntryType.demo_topup, amountPaise: 100000 }, // +₹1000 available
      { entryType: LedgerEntryType.commitment_lock, amountPaise: 20000 }, // ₹200 locked
      { entryType: LedgerEntryType.commitment_lock, amountPaise: 15000 }, // ₹150 locked
      { entryType: LedgerEntryType.commitment_lock, amountPaise: 10000 }, // ₹100 locked
      { entryType: LedgerEntryType.commitment_return, amountPaise: 20000 }, // ₹200 returned
      { entryType: LedgerEntryType.commitment_forfeiture, amountPaise: 15000 }, // ₹150 forfeited -> charity
      { entryType: LedgerEntryType.cancellation_release, amountPaise: 10000 }, // ₹100 cancelled -> available
    ]);

    expect(summary).toEqual({
      availableBalancePaise: 85000, // 1000 - 450 + 200 + 100 = ₹850
      lockedBalancePaise: 0,
      totalReturnedPaise: 20000,
      totalForfeitedPaise: 15000,
      totalCharityAllocatedPaise: 15000,
    });
  });
});

describe('Wallet API (integration)', () => {
  let accessToken: string;

  beforeAll(async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD, name: 'Wallet Tester' });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

    accessToken = loginRes.body.data.accessToken;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('GET /api/v1/wallet', () => {
    it('requires authentication', async () => {
      const res = await request(app).get('/api/v1/wallet');
      expect(res.status).toBe(401);
    });

    it('starts with zero balance for a new user (no default balance)', async () => {
      const res = await request(app)
        .get('/api/v1/wallet')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual({
        availableBalancePaise: 0,
        lockedBalancePaise: 0,
        totalReturnedPaise: 0,
        totalForfeitedPaise: 0,
        totalCharityAllocatedPaise: 0,
      });
    });
  });

  describe('POST /api/v1/wallet/demo-topups', () => {
    it('requires authentication', async () => {
      const res = await request(app)
        .post('/api/v1/wallet/demo-topups')
        .send({ amountRupees: 100 });
      expect(res.status).toBe(401);
    });

    it('adds simulated funds in integer paise and creates a ledger entry', async () => {
      const res = await request(app)
        .post('/api/v1/wallet/demo-topups')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ amountRupees: 500 });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.isDuplicate).toBe(false);
      expect(res.body.data.notice).toContain('[DEMO]');
      expect(res.body.data.entry.amountPaise).toBe(50000);
      expect(res.body.data.entry.amountRupees).toBe(500);
      expect(res.body.data.entry.entryType).toBe('demo_topup');
      expect(res.body.data.newBalance.availableBalancePaise).toBe(50000);
    });

    it('is idempotent for repeated requests with the same idempotencyKey', async () => {
      const key = `idem-seq-${Date.now()}`;

      const first = await request(app)
        .post('/api/v1/wallet/demo-topups')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ amountRupees: 100, idempotencyKey: key });

      const second = await request(app)
        .post('/api/v1/wallet/demo-topups')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ amountRupees: 100, idempotencyKey: key });

      expect(first.status).toBe(201);
      expect(first.body.data.isDuplicate).toBe(false);
      expect(second.status).toBe(200);
      expect(second.body.data.isDuplicate).toBe(true);
      expect(second.body.data.entry.id).toBe(first.body.data.entry.id);
      expect(second.body.data.newBalance.availableBalancePaise).toBe(60000);
    });

    it('handles concurrent duplicate requests with the same idempotencyKey safely', async () => {
      const key = `idem-concurrent-${Date.now()}`;

      const [r1, r2] = await Promise.all([
        request(app)
          .post('/api/v1/wallet/demo-topups')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ amountRupees: 50, idempotencyKey: key }),
        request(app)
          .post('/api/v1/wallet/demo-topups')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ amountRupees: 50, idempotencyKey: key }),
      ]);

      const statuses = [r1.status, r2.status].sort();
      expect(statuses).toEqual([200, 201]);

      const walletRes = await request(app)
        .get('/api/v1/wallet')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(walletRes.body.data.availableBalancePaise).toBe(65000);
    });

    it('supports Idempotency-Key header as fallback', async () => {
      const key = `idem-header-${Date.now()}`;

      const first = await request(app)
        .post('/api/v1/wallet/demo-topups')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Idempotency-Key', key)
        .send({ amountRupees: 25 });

      const second = await request(app)
        .post('/api/v1/wallet/demo-topups')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Idempotency-Key', key)
        .send({ amountRupees: 25 });

      expect(first.status).toBe(201);
      expect(second.status).toBe(200);
      expect(second.body.data.isDuplicate).toBe(true);
    });

    it('rejects invalid amounts (zero, negative, decimal, over ₹10,000)', async () => {
      for (const amountRupees of [0, -100, 10.5, 20000]) {
        const res = await request(app)
          .post('/api/v1/wallet/demo-topups')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ amountRupees });
        expect(res.status).toBe(400);
      }
    });

    it('returns 403 when DEMO_TOPUP_ENABLED is false', async () => {
      const originalFlag = env.DEMO_TOPUP_ENABLED;
      env.DEMO_TOPUP_ENABLED = false;
      try {
        const res = await request(app)
          .post('/api/v1/wallet/demo-topups')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ amountRupees: 100 });

        expect(res.status).toBe(403);
        expect(res.body.success).toBe(false);
      } finally {
        env.DEMO_TOPUP_ENABLED = originalFlag;
      }
    });
  });

  describe('GET /api/v1/wallet/transactions', () => {
    it('requires authentication', async () => {
      const res = await request(app).get('/api/v1/wallet/transactions');
      expect(res.status).toBe(401);
    });

    it('returns paginated ledger history newest-first', async () => {
      const res = await request(app)
        .get('/api/v1/wallet/transactions?page=1&pageSize=2')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.page).toBe(1);
      expect(res.body.data.pageSize).toBe(2);
      expect(res.body.data.items.length).toBe(2);
      expect(res.body.data.total).toBeGreaterThanOrEqual(4);
      expect(res.body.data.items[0].entryType).toBe('demo_topup');
    });

    it('rejects invalid pagination parameters', async () => {
      const res = await request(app)
        .get('/api/v1/wallet/transactions?page=0&pageSize=500')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(res.status).toBe(400);
    });
  });
});
