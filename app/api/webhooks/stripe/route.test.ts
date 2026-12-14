// Tests pour app/api/webhooks/stripe/route.ts : la fin d'un abonnement ramène l'organisation au palier gratuit.

import { beforeEach, describe, expect, it, vi } from 'vitest';

const updates: { values: Record<string, unknown>; column: string; value: unknown }[] = [];

vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({
    from: () => ({
      update: (values: Record<string, unknown>) => ({
        eq: async (column: string, value: unknown) => {
          updates.push({ values, column, value });
          return { error: null };
        },
      }),
    }),
  }),
}));

let nextEvent: unknown = null;

vi.mock('@/lib/billing/stripe', () => ({
  getStripeClient: () => ({ webhooks: { constructEvent: () => nextEvent } }),
  planForPriceId: () => null,
}));

const { POST } = await import('./route');

const request = () =>
  new Request('http://localhost/api/webhooks/stripe', {
    method: 'POST',
    headers: { 'stripe-signature': 'sig' },
    body: '{}',
  });

describe('POST /api/webhooks/stripe', () => {
  beforeEach(() => {
    updates.length = 0;
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
  });

  it('moves the organization back to the free plan when its subscription ends', async () => {
    nextEvent = { type: 'customer.subscription.deleted', data: { object: { customer: 'cus_123' } } };

    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(updates).toEqual([
      {
        values: { stripe_subscription_id: null, stripe_subscription_status: 'canceled', plan: 'free' },
        column: 'stripe_customer_id',
        value: 'cus_123',
      },
    ]);
  });
});
