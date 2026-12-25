import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/ai/openai', () => ({ structuredOutput: vi.fn() }));
const deleteChatbotChunks = vi.fn(async (_id: string) => undefined);
vi.mock('@/lib/rag/elasticsearch', () => ({ deleteChatbotChunks: (id: string) => deleteChatbotChunks(id) }));
const reindexDocumentFromText = vi.fn(async (_admin: unknown, _p: { documentId: string; filename: string }) => ({ status: 'indexed' }));
vi.mock('@/lib/rag/ingest', () => ({
  reindexDocumentFromText: (admin: unknown, p: { documentId: string; filename: string }) => reindexDocumentFromText(admin, p),
}));

const { buildCustomDemo, createCustomDemo, DEMO_ORG_ID, purgeCustomDemos } = await import('@/lib/landing/customDemo');

const product = (i: number, extra = {}) => ({
  name: `Bouquet ${i}`,
  category: i % 2 ? 'Bouquet' : 'Plante',
  values: [`${20 + i} cm`, i % 3 ? 'Rose' : 'Blanc'],
  price: 10 + i,
  priceUnit: 'la pièce',
  availability: 'disponible',
  description: 'Un bouquet de saison.',
  ...extra,
});
const raw = {
  accepted: true,
  companyName: 'Fleurs du Talus',
  welcome: 'Bonjour !',
  attributes: ['Hauteur', 'Couleur'],
  products: Array.from({ length: 8 }, (_, i) => product(i + 1)),
  guide: '## Horaires\n\nDu mardi au samedi.',
  questions: ['Un bouquet à moins de 20 € ?', ''],
};

describe('buildCustomDemo (roadmap V2 P2.5)', () => {
  it('turns the answer into product sheets, criteria and a behaviour', () => {
    const demo = buildCustomDemo(raw)!;
    expect(demo.products).toHaveLength(8);
    expect(demo.products[0].markdown).toContain('Prix : 11,00 € la pièce');
    expect(demo.products[0].markdown).toContain('Hauteur : 21 cm');
    expect(demo.fields.find((f) => f.label === 'Prix')?.type).toBe('prix');
    expect(demo.fields.map((f) => f.label)).toEqual(expect.arrayContaining(['Catégorie', 'Couleur']));
    expect(demo.systemPrompt).toContain('Fleurs du Talus');
    expect(demo.systemPrompt).not.toContain('[nom');
    expect(demo.systemPrompt).toContain('rien ne peut être commandé ici');
    expect(demo.questions).toEqual(['Un bouquet à moins de 20 € ?']);
  });

  it('refuses a declined activity or a catalogue too small', () => {
    expect(buildCustomDemo({ ...raw, accepted: false })).toBeNull();
    expect(buildCustomDemo({ ...raw, products: raw.products.slice(0, 3) })).toBeNull();
    expect(buildCustomDemo({ ...raw, products: raw.products.map((p) => ({ ...p, price: 0 })) })).toBeNull();
    expect(buildCustomDemo(null)).toBeNull();
  });

  it('never lets an attribute replace the name or the price', () => {
    const demo = buildCustomDemo({ ...raw, attributes: ['Prix', 'Couleur'] })!;
    expect(demo.products[0].markdown).toContain('Prix : 11,00 € la pièce');
  });
});

// Base simulée : chaque appel est noté, avec les filtres reçus.
function fakeAdmin(expired: string[] = []) {
  const calls: { table: string; op: string; value?: unknown; filters: [string, unknown][] }[] = [];
  const from = (table: string) => {
    const call = { table, op: 'select', value: undefined as unknown, filters: [] as [string, unknown][] };
    calls.push(call);
    const result = () => {
      if (call.op === 'insert' && table === 'documents') {
        return { data: (call.value as { external_id: string | null }[]).map((d, i) => ({ id: `d${i}`, external_id: d.external_id })), error: null };
      }
      return { data: call.op === 'insert' ? { id: 'bot' } : expired.map((id) => ({ id })), error: null };
    };
    const q: Record<string, unknown> = {
      then: (ok: (v: unknown) => unknown) => Promise.resolve(result()).then(ok),
      single: async () => result(),
    };
    for (const m of ['select', 'limit']) q[m] = () => q;
    for (const m of ['eq', 'lt']) q[m] = (c: string, v: unknown) => (call.filters.push([c, v]), q);
    q.insert = (v: unknown) => ((call.op = 'insert'), (call.value = v), q);
    q.delete = () => ((call.op = 'delete'), q);
    return q;
  };
  return { client: { from } as never, calls };
}

describe('createCustomDemo', () => {
  it('creates a public corpus limited to our site and indexes every sheet and the guide', async () => {
    reindexDocumentFromText.mockClear();
    const { client, calls } = fakeAdmin();
    expect(await createCustomDemo(client, buildCustomDemo(raw)!, 'https://exemple.fr')).toBe('bot');
    expect(calls[0].value).toMatchObject({ organization_id: DEMO_ORG_ID, allowed_origins: ['https://exemple.fr'], is_public: true });
    expect(reindexDocumentFromText).toHaveBeenCalledTimes(9);
  });

  it('removes the corpus when the indexing fails', async () => {
    reindexDocumentFromText.mockResolvedValue({ status: 'error' });
    const { client, calls } = fakeAdmin();
    await expect(createCustomDemo(client, buildCustomDemo(raw)!, 'https://exemple.fr')).rejects.toThrow('non indexées');
    expect(calls.at(-1)).toMatchObject({ table: 'chatbots', op: 'delete' });
  });
});

describe('purgeCustomDemos', () => {
  it('only removes old corpora of the reserved organization', async () => {
    deleteChatbotChunks.mockClear();
    const { client, calls } = fakeAdmin(['a', 'b']);
    expect(await purgeCustomDemos(client, new Date('2026-12-26T03:00:00Z'))).toEqual({ removed: 2 });
    expect(calls[0].filters).toEqual([['organization_id', DEMO_ORG_ID], ['created_at', '2026-12-25T03:00:00.000Z']]);
    for (const c of calls.filter((x) => x.op === 'delete')) expect(c.filters).toContainEqual(['organization_id', DEMO_ORG_ID]);
    expect(deleteChatbotChunks).toHaveBeenCalledTimes(2);
  });
});
