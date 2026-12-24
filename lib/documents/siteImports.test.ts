import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/rag/documentCaps', () => ({ checkDocumentCap: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/rag/elasticsearch', () => ({ deleteDocumentChunks: vi.fn(async () => {}) }));
vi.mock('@/lib/rag/ingest', () => ({ processUrlDocument: vi.fn(async () => ({ status: 'indexed' })) }));

const { parseSiteUrls, siteImportsReady, startSiteImport } = await import('./siteImports');
const { runSiteImport } = await import('./runSiteImport');
const { describeSiteImport } = await import('./siteImportText');
const { checkDocumentCap } = await import('@/lib/rag/documentCaps');
const { deleteDocumentChunks } = await import('@/lib/rag/elasticsearch');
const { processUrlDocument } = await import('@/lib/rag/ingest');

type Doc = { id: string; source_url: string; status: string; source_provider?: string };

// Base simulée : battement, insertion et mises à jour de l'import, documents déjà créés par lui.
function fakeAdmin(opts: { seenAt?: string | null; insertError?: { code: string }; docs?: Doc[]; stopAfter?: number } = {}) {
  const saves: Record<string, unknown>[] = [];
  const documents: Record<string, unknown>[] = [];
  const imports: Record<string, unknown>[] = [];
  const from = (table: string) => {
    const filters: Record<string, unknown> = {};
    let patch: Record<string, unknown> | null = null;
    let row: Record<string, unknown> | null = null;
    const result = () => {
      if (table === 'service_heartbeats') return { data: opts.seenAt ? { seen_at: opts.seenAt } : null, error: null };
      if (table === 'chatbots') return { data: { use_ai_indexing: true }, error: null };
      if (table === 'documents' && row) return { data: { id: `new-${documents.length}` }, error: null };
      if (table === 'documents') return { data: (opts.docs ?? []).filter((d) => d.source_url === filters.source_url), error: null };
      if (patch) return { data: opts.stopAfter !== undefined && saves.length > opts.stopAfter ? [] : [{ id: 'i1' }], error: null };
      return opts.insertError ? { data: null, error: opts.insertError } : { data: { id: 'i1', status: 'queued' }, error: null };
    };
    const b = {
      select: () => b,
      limit: () => b,
      gte: () => b,
      eq: (col: string, value: unknown) => ((filters[col] = value), b),
      insert: (r: Record<string, unknown>) => ((row = r), (table === 'documents' ? documents : imports).push(r), b),
      update: (r: Record<string, unknown>) => ((patch = r), saves.push(r), b),
      single: async () => result(),
      maybeSingle: async () => result(),
      then: (resolve: (v: unknown) => unknown) => resolve(result()),
    };
    return b;
  };
  return { client: { from } as never, saves, documents, imports };
}

const job = (over: Record<string, unknown> = {}) =>
  ({
    id: 'i1', organization_id: 'o1', chatbot_id: 'c1', status: 'running', site_url: 'https://a.fr', created_at: '2026-12-24T10:00:00Z',
    urls: ['https://a.fr/1', 'https://a.fr/2', 'https://a.fr/3', 'https://a.fr/4'], total: 4, processed: 0, added_count: 0, failed_count: 0, api_key_id: null, ...over,
  }) as never;

beforeEach(() => vi.clearAllMocks());

describe('parseSiteUrls', () => {
  it('keeps http addresses once, and refuses anything else or too many pages', () => {
    expect(parseSiteUrls(['https://a.fr/x', ' https://a.fr/x '])).toEqual({ ok: true, urls: ['https://a.fr/x'] });
    expect(parseSiteUrls(['file:///etc/passwd']).ok).toBe(false);
    expect(parseSiteUrls([]).ok).toBe(false);
    expect(parseSiteUrls([12]).ok).toBe(false);
    expect(parseSiteUrls(Array.from({ length: 501 }, (_, i) => `https://a.fr/${i}`)).ok).toBe(false);
  });
});

describe('startSiteImport', () => {
  const params = { organizationId: 'o1', chatbotId: 'c1', siteUrl: 'https://a.fr', urls: ['https://a.fr/1'] };

  it('is unavailable without a recent worker heartbeat, so nothing waits in a queue nobody reads', async () => {
    const now = Date.parse('2026-12-24T12:00:00Z');
    expect(await siteImportsReady(fakeAdmin().client, now)).toBe(false);
    expect(await siteImportsReady(fakeAdmin({ seenAt: '2026-12-24T11:50:00Z' }).client, now)).toBe(false);
    expect(await siteImportsReady(fakeAdmin({ seenAt: '2026-12-24T11:59:00Z' }).client, now)).toBe(true);
    const db = fakeAdmin();
    expect(await startSiteImport(db.client, params)).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(db.imports).toEqual([]);
  });

  it('queues the pages, tolerates a missing table and allows one active import per corpus', async () => {
    const seenAt = new Date().toISOString();
    const db = fakeAdmin({ seenAt });
    expect(await startSiteImport(db.client, params)).toMatchObject({ ok: true });
    expect(db.imports[0]).toMatchObject({ organization_id: 'o1', chatbot_id: 'c1', total: 1 });
    expect(await startSiteImport(fakeAdmin({ seenAt, insertError: { code: 'PGRST205' } }).client, params)).toMatchObject({ reason: 'unavailable' });
    expect(await startSiteImport(fakeAdmin({ seenAt, insertError: { code: '23505' } }).client, params)).toMatchObject({ reason: 'active' });
  });

  it('refuses beyond the document cap of the plan', async () => {
    vi.mocked(checkDocumentCap).mockResolvedValueOnce({ ok: false, error: 'Plafond' });
    expect(await startSiteImport(fakeAdmin({ seenAt: new Date().toISOString() }).client, params)).toMatchObject({ reason: 'cap', error: 'Plafond' });
  });
});

describe('runSiteImport', () => {
  it('adds every page with the corpus setting, counts the failures and finishes', async () => {
    vi.mocked(processUrlDocument).mockResolvedValueOnce({ status: 'error' });
    const db = fakeAdmin();
    await runSiteImport(db.client, job());
    expect(db.documents).toHaveLength(4);
    expect(processUrlDocument).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ url: 'https://a.fr/4', useAiIndexing: true }));
    expect(db.saves.at(-1)).toMatchObject({ status: 'done', processed: 4, added_count: 3, failed_count: 1 });
  });

  it('resumes after the counted pages without adding a page twice', async () => {
    const db = fakeAdmin({
      docs: [
        { id: 'd3', source_url: 'https://a.fr/3', status: 'indexed' },
        { id: 'd4', source_url: 'https://a.fr/4', status: 'processing' },
      ],
    });
    await runSiteImport(db.client, job({ processed: 2, added_count: 2 }));
    expect(db.documents).toEqual([]);
    expect(deleteDocumentChunks).toHaveBeenCalledWith('d4');
    expect(vi.mocked(processUrlDocument).mock.calls.map((c) => c[1].documentId)).toEqual(['d4']);
    expect(db.saves.at(-1)).toMatchObject({ status: 'done', processed: 4, added_count: 4 });
  });

  it('stops after the current pages when the client cancels', async () => {
    const db = fakeAdmin({ stopAfter: 0 });
    await runSiteImport(db.client, job());
    expect(db.documents).toHaveLength(3);
    expect(db.saves).toHaveLength(1);
  });

  it('stops with the reason at the document cap, and keeps standard indexing for an AI tool', async () => {
    vi.mocked(checkDocumentCap).mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, error: 'Plafond' });
    const db = fakeAdmin();
    await runSiteImport(db.client, job({ api_key_id: 'k1' }));
    expect(processUrlDocument).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ useAiIndexing: false }));
    expect(db.documents[0]).toMatchObject({ source_provider: 'mcp', api_key_id: 'k1' });
    expect(db.saves.at(-1)).toMatchObject({ status: 'error', error_message: 'Plafond', processed: 3 });
  });
});

describe('describeSiteImport', () => {
  it('says where the import is', () => {
    const base = { id: 'i', site_url: '', total: 40, processed: 12, added_count: 11, failed_count: 1, error_message: null, created_at: '', finished_at: null };
    expect(describeSiteImport({ ...base, status: 'running' })).toContain('12 sur 40 pages');
    expect(describeSiteImport({ ...base, status: 'cancelled' })).toContain('11 pages ajoutées sur 40');
    expect(describeSiteImport({ ...base, status: 'error', error_message: 'Plafond atteint.' })).toContain('Plafond atteint.');
  });
});
