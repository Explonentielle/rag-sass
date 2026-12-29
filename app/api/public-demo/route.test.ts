import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendEmail = vi.fn();
const rateHit = vi.fn();
const generateCustomDemo = vi.fn();
vi.mock('@/lib/email', () => ({ sendEmail: (p: unknown) => sendEmail(p) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { plan: 'pro', overage_mode: 'stop' } }) }) }) }),
  }),
}));
vi.mock('@/lib/chat/sharedRateLimit', () => ({ ipFingerprint: () => 'ip', sharedRateHit: (_admin: unknown, key: string, limit: number) => rateHit(key, limit) }));
vi.mock('@/lib/billing/usage', () => ({ checkQuota: async () => ({ blocked: false }), recordUsageEvent: vi.fn() }));
vi.mock('@/lib/ai/usageMeter', () => ({ currentUsage: () => ({}), withUsageMeter: (fn: () => unknown) => fn() }));
vi.mock('@/lib/chat/publicWidgetConfig', () => ({ loadPublicWidgetConfig: async () => ({}) }));
vi.mock('@/lib/landing/customDemo', () => ({
  DEMO_ORG_ID: 'org',
  generateCustomDemo: (d: string) => generateCustomDemo(d),
  createCustomDemo: async () => 'bot-1',
}));

const { POST: askCode } = await import('./code/route');
const { POST: verify } = await import('./verify/route');
const { POST: create } = await import('./route');

const call = (path: string, body: unknown, origin = 'https://corpus.test') =>
  new Request(`https://corpus.test/api/public-demo${path}`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const description = 'Je suis fleuriste, bouquets et plantes.';

async function getPass(): Promise<string> {
  const { challenge } = await (await askCode(call('/code', { email: 'jean@exemple.fr' }))).json();
  const code = /: (\d{6})/.exec(sendEmail.mock.calls.at(-1)![0].body)![1];
  return (await (await verify(call('/verify', { challenge, code }))).json()).pass;
}

beforeEach(() => {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'cle-de-test');
  vi.stubEnv('PRODUCT_OWNER_EMAIL', 'fondateur@exemple.fr');
  sendEmail.mockReset().mockResolvedValue(undefined);
  rateHit.mockReset().mockResolvedValue({ allowed: true });
  generateCustomDemo.mockReset().mockResolvedValue({ companyName: 'Fleurs du Talus', products: [], fields: [] });
});

describe('démo sur mesure contre un email vérifié', () => {
  it('refuse de créer sans laissez-passer, avant tout appel au modèle', async () => {
    for (const pass of [undefined, 'faux.jeton']) {
      expect((await create(call('', { description, pass }))).status).toBe(401);
    }
    expect(generateCustomDemo).not.toHaveBeenCalled();
  });

  it('envoie un code à l’adresse donnée, puis crée la démo et prévient le fondateur', async () => {
    const pass = await getPass();
    expect(sendEmail.mock.calls[0][0].to).toBe('jean@exemple.fr');
    const res = await create(call('', { description, pass, contact: true }));
    expect(res.status).toBe(200);
    expect((await res.json()).chatbotId).toBe('bot-1');
    const notice = sendEmail.mock.calls[1][0];
    expect(notice.to).toBe('fondateur@exemple.fr');
    expect(notice.body).toContain('jean@exemple.fr');
    expect(notice.body).toContain(description);
    expect(notice.body).toContain('recontacté : oui');
  });

  it('signale au fondateur de ne pas relancer sans accord', async () => {
    await create(call('', { description, pass: await getPass() }));
    expect(sendEmail.mock.calls[1][0].body).toContain('non, ne pas relancer');
  });

  it('crée quand même la démo si l’avis au fondateur échoue', async () => {
    const pass = await getPass();
    sendEmail.mockRejectedValueOnce(new Error('Resend a répondu 500: jean@exemple.fr'));
    expect((await create(call('', { description, pass }))).status).toBe(200);
  });

  it('refuse un mauvais code, trop d’essais, et un compteur illisible', async () => {
    const { challenge } = await (await askCode(call('/code', { email: 'jean@exemple.fr' }))).json();
    const code = /: (\d{6})/.exec(sendEmail.mock.calls[0][0].body)![1];
    const wrong = code === '000000' ? '000001' : '000000';
    expect((await verify(call('/verify', { challenge, code: wrong }))).status).toBe(400);
    rateHit.mockResolvedValueOnce({ allowed: false });
    expect((await verify(call('/verify', { challenge, code }))).status).toBe(429);
    rateHit.mockResolvedValueOnce(null);
    expect((await verify(call('/verify', { challenge, code }))).status).toBe(429);
  });

  it('limite les codes et les créations par adresse email', async () => {
    const pass = await getPass();
    rateHit.mockImplementation(async (key: string) => ({ allowed: !key.includes(':email:') }));
    sendEmail.mockClear();
    expect((await askCode(call('/code', { email: 'jean@exemple.fr' }))).status).toBe(429);
    expect((await create(call('', { description, pass }))).status).toBe(429);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(generateCustomDemo).not.toHaveBeenCalled();
  });

  it('refuse un autre site et une adresse invalide, sans envoyer d’email', async () => {
    expect((await askCode(call('/code', { email: 'jean@exemple.fr' }, 'https://ailleurs.test'))).status).toBe(403);
    expect((await verify(call('/verify', {}, 'https://ailleurs.test'))).status).toBe(403);
    expect((await askCode(call('/code', { email: 'pas une adresse' }))).status).toBe(400);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
