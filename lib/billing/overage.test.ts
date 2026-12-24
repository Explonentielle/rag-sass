import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/billing/stripe', () => ({ chargeOverage: vi.fn(async () => ({ id: 'pi_1' })) }));
const { chargeOverageBlocks } = await import('./overage');
const { chargeOverage } = await import('@/lib/billing/stripe');

function ledger(insertError: { message: string } | null = null) {
  const inserted: Record<string, unknown>[] = [];
  const updated: Record<string, unknown>[] = [];
  const client = {
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        inserted.push(row);
        return { select: () => ({ single: async () => ({ data: insertError ? null : { id: 'c1' }, error: insertError }) }) };
      },
      update: (row: Record<string, unknown>) => ({ eq: async () => (updated.push(row), { error: null }) }),
    }),
  } as never;
  return { client, inserted, updated };
}
const params = { organizationId: 'o1', customerId: 'cus', subscriptionId: null, periodStart: '2026-12-01', blocks: 2, amountCents: 1000 };

describe('chargeOverageBlocks', () => {
  beforeEach(() => vi.mocked(chargeOverage).mockClear());

  it('writes the ledger before charging, with a key that ties the payment to that line', async () => {
    const db = ledger();
    expect(await chargeOverageBlocks(db.client, {} as never, params)).toBe('charged');
    expect(db.inserted[0]).toMatchObject({ blocks_charged: 2, status: 'succeeded' });
    expect(chargeOverage).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ amountCents: 1000, idempotencyKey: 'overage-c1' }));
    expect(db.updated).toEqual([{ stripe_payment_intent_id: 'pi_1' }]);
  });

  it('never charges when the ledger cannot be written', async () => {
    expect(await chargeOverageBlocks(ledger({ message: 'down' }).client, {} as never, params)).toBe('failed');
    expect(chargeOverage).not.toHaveBeenCalled();
  });

  it('marks a refused payment as failed, so it is tried again the next day', async () => {
    vi.mocked(chargeOverage).mockRejectedValueOnce(Object.assign(new Error('declined'), { type: 'StripeCardError' }));
    const db = ledger();
    expect(await chargeOverageBlocks(db.client, {} as never, params)).toBe('failed');
    expect(db.updated).toEqual([{ status: 'failed' }]);
  });

  it('keeps the line when the answer was lost: the customer may have been charged', async () => {
    vi.mocked(chargeOverage).mockRejectedValueOnce(Object.assign(new Error('timeout'), { type: 'StripeConnectionError' }));
    const db = ledger();
    expect(await chargeOverageBlocks(db.client, {} as never, params)).toBe('failed');
    expect(db.updated).toEqual([]);
  });
});
