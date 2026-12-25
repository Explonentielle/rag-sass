// Tests de /api/product-click (roadmap V2 P6.34) : seul un vrai produit d'un corpus public, depuis le widget, est compté.

import { beforeEach, describe, expect, it, vi } from 'vitest';

const rows = vi.fn();
const query = { select: () => query, eq: () => query, limit: async () => ({ data: rows() }) };
vi.mock('@/lib/supabase/admin', () => ({ getAdminClient: () => ({ from: () => query }) }));
vi.mock('@/lib/chat/sharedRateLimit', () => ({ ipFingerprint: () => 'x', sharedRateHit: vi.fn() }));
vi.mock('@/lib/chat/productStats', () => ({ recordProductStats: vi.fn() }));

const { sharedRateHit } = await import('@/lib/chat/sharedRateLimit');
const { recordProductStats } = await import('@/lib/chat/productStats');
const { POST } = await import('./route');

const id = '11111111-1111-4111-8111-111111111111';
const click = (body: unknown, origin = 'https://app.test') =>
  POST(new Request('https://app.test/api/product-click', { method: 'POST', headers: { origin }, body: JSON.stringify(body) }));

beforeEach(() => {
  vi.mocked(recordProductStats).mockReset();
  vi.mocked(sharedRateHit).mockReset().mockResolvedValue({ allowed: true });
  rows.mockReset().mockReturnValue([{ id: 'd1' }]);
});

describe('POST /api/product-click', () => {
  it('counts the click on a product of the corpus', async () => {
    expect((await click({ chatbotId: id, product: 'Plaque BA13' })).status).toBe(204);
    expect(recordProductStats).toHaveBeenCalledWith(expect.anything(), id, ['Plaque BA13'], 'click');
  });

  it('refuses another site, a wrong request, an unknown product and a robot', async () => {
    expect((await click({ chatbotId: id, product: 'Plaque' }, 'https://autre.test')).status).toBe(403);
    expect((await click({ chatbotId: 'x', product: 'Plaque' })).status).toBe(400);
    expect((await click({ chatbotId: id, product: 'a'.repeat(201) })).status).toBe(400);
    rows.mockReturnValue([]);
    expect((await click({ chatbotId: id, product: 'Inventé' })).status).toBe(404);
    vi.mocked(sharedRateHit).mockResolvedValue({ allowed: false });
    expect((await click({ chatbotId: id, product: 'Plaque' })).status).toBe(429);
    expect(recordProductStats).not.toHaveBeenCalled();
  });
});
