import { beforeEach, describe, expect, it, vi } from 'vitest';

let user: { id: string } | null = { id: 'u1' };
let plan = 'pme';
let webhook: string | null = 'https://crm.exemple.fr/hook';
const updates: Record<string, unknown>[] = [];
const lead = { id: 'l1', chatbotId: 'c1', score: 'chaud', summary: 'Vélo', contact: 'marie@exemple.fr', card: null, status: 'nouveau' };
const deliverWebhook = vi.fn();
const getLead = vi.fn();

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/agent/leadRecords', () => ({ getLead }));
vi.mock('@/lib/agent/leadWebhook', () => ({ deliverWebhook, resolveWebhookTarget: (url: string | null) => (url ? { url, secret: 's' } : null) }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: table === 'organizations' ? { plan } : { id: 'c1', name: 'Vélos', organization_id: 'o1', lead_webhook_url: webhook, lead_webhook_secret: 'x' } }),
        }),
      }),
      update: (values: Record<string, unknown>) => ({ eq: async () => (updates.push(values), { error: null }) }),
    }),
  }),
}));

const { POST } = await import('./route');
const send = () => POST(new Request('https://app.exemple.fr'), { params: Promise.resolve({ leadId: 'l1' }) });

beforeEach(() => {
  user = { id: 'u1' };
  plan = 'pme';
  webhook = 'https://crm.exemple.fr/hook';
  updates.length = 0;
  deliverWebhook.mockReset().mockResolvedValue({ ok: true, status: 200 });
  getLead.mockReset().mockResolvedValue(lead);
});

describe('POST /api/leads/[leadId]/crm', () => {
  it('sends the lead with the contact details of the visitor, then notes the date', async () => {
    expect((await send()).status).toBe(200);
    expect(deliverWebhook).toHaveBeenCalledWith(expect.anything(), 'lead.transferred', expect.objectContaining({ lead_id: 'l1', email: 'marie@exemple.fr', summary: 'Vélo', status: 'nouveau' }));
    expect(updates[0]).toHaveProperty('crm_sent_at');
  });

  it('prefers the card written by the team', async () => {
    getLead.mockResolvedValue({ ...lead, card: { name: 'Marie', company: 'M', email: 'pro@exemple.fr', phone: '', note: 'rappeler' } });
    await send();
    expect(deliverWebhook.mock.calls[0][2]).toMatchObject({ name: 'Marie', email: 'pro@exemple.fr', note: 'rappeler' });
  });

  it('sends nothing without session, lead, plan or CRM', async () => {
    user = null;
    expect((await send()).status).toBe(401);
    user = { id: 'u1' };
    plan = 'pro';
    expect((await send()).status).toBe(403);
    plan = 'pme';
    webhook = null;
    expect((await send()).status).toBe(400);
    getLead.mockResolvedValue(null);
    expect((await send()).status).toBe(404);
    expect(deliverWebhook).not.toHaveBeenCalled();
  });

  it('says so when the CRM refuses, without noting a date', async () => {
    deliverWebhook.mockResolvedValue({ ok: false, status: 500, error: 'Le destinataire a répondu 500.' });
    const res = await send();
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain('500');
    expect(updates).toEqual([]);
  });
});
