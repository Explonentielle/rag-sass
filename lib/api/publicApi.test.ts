import { beforeEach, describe, expect, it, vi } from 'vitest';

const ROWS = [
  { id: 'c1', name: 'Catalogue', use_case: 'site_widget', corpus_type: null, catalog_fields: null, system_prompt_template: 'p', use_documents: true },
  { id: 'c2', name: 'Interne', use_case: 'internal_assistant', corpus_type: null, catalog_fields: null, system_prompt_template: 'p', use_documents: true },
];
const orgFilter = vi.fn();
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({
    from: () => ({ select: () => ({ eq: (col: string, id: string) => (orgFilter(col, id), { order: async () => ({ data: ROWS, error: null }) }) }) }),
  }),
}));
vi.mock('@/lib/mcp/apiKeys', async (original) => ({ ...(await original<typeof import('@/lib/mcp/apiKeys')>()), verifyApiKey: vi.fn() }));
vi.mock('@/lib/mcp/writeJournal', async (original) => ({ ...(await original<typeof import('@/lib/mcp/writeJournal')>()), hitMcpRate: vi.fn() }));
vi.mock('@/lib/billing/usage', async (original) => ({
  ...(await original<typeof import('@/lib/billing/usage')>()),
  checkQuota: vi.fn(),
  recordUsageEvent: vi.fn(async () => {}),
}));
vi.mock('@/lib/rag/retrieve', async (original) => ({
  ...(await original<typeof import('@/lib/rag/retrieve')>()),
  retrieveForQuestion: vi.fn(async () => ({ chunks: [{ content: 'Texte', document_id: 'd1', document_filename: 'a.pdf', chunk_index: 0, score: 1 }] })),
}));
vi.mock('@/lib/chat/testAnswer', () => ({
  answerTestQuestion: vi.fn(async () => ({ answer: 'Oui.', sources: ['a.pdf'], truncated: false, trace: { credits: 1 } })),
}));

const { verifyApiKey } = await import('@/lib/mcp/apiKeys');
const { hitMcpRate } = await import('@/lib/mcp/writeJournal');
const { checkQuota, recordUsageEvent } = await import('@/lib/billing/usage');
const { retrieveForQuestion } = await import('@/lib/rag/retrieve');
const { answerTestQuestion } = await import('@/lib/chat/testAnswer');
const corpora = await import('@/app/api/v1/corpora/route');
const search = await import('@/app/api/v1/search/route');
const answer = await import('@/app/api/v1/answer/route');

const headers = { authorization: 'Bearer corpus_x' };
const post = (body: unknown) => new Request('http://localhost/api/v1/x', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const openKey = (chatbotIds: string[] | null) =>
  vi.mocked(verifyApiKey).mockResolvedValue({
    ok: true,
    context: { keyId: 'k1', organizationId: 'o1', plan: 'pme', overageMode: 'block', chatbotIds, canWrite: false, canUpdate: false, canDelete: false, canConfigure: false },
  });
async function errorOf(res: Response) {
  return { status: res.status, code: (await res.json()).error.code };
}

describe('API publique /api/v1', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    openKey(null);
    vi.mocked(hitMcpRate).mockResolvedValue({ allowed: true });
    vi.mocked(checkQuota).mockResolvedValue({ blocked: false } as never);
  });

  it('refuses a missing key, an unknown key and a plan without API', async () => {
    expect(await errorOf(await corpora.GET(new Request('http://localhost')))).toEqual({ status: 401, code: 'unauthorized' });
    vi.mocked(verifyApiKey).mockResolvedValue({ ok: false, status: 401, error: 'Clé invalide' });
    expect(await errorOf(await search.POST(post({ query: 'x' })))).toEqual({ status: 401, code: 'unauthorized' });
    vi.mocked(verifyApiKey).mockResolvedValue({ ok: false, status: 403, error: 'palier' });
    expect(await errorOf(await answer.POST(post({ question: 'x' })))).toEqual({ status: 403, code: 'plan_required' });
    expect(retrieveForQuestion).not.toHaveBeenCalled();
    expect(answerTestQuestion).not.toHaveBeenCalled();
  });

  it('lists only the corpora opened to the key, inside its organization, without their settings', async () => {
    openKey(['c1']);
    const body = await (await corpora.GET(new Request('http://localhost', { headers }))).json();
    expect(body.corpora.map((c: { id: string }) => c.id)).toEqual(['c1']);
    expect(Object.keys(body.corpora[0]).sort()).toEqual(['id', 'name', 'type', 'visibility']);
    expect(orgFilter).toHaveBeenCalledWith('organization_id', 'o1');
  });

  it('never searches a corpus that the key does not open', async () => {
    openKey(['c1']);
    expect(await errorOf(await search.POST(post({ query: 'x', corpus_id: 'c2' })))).toEqual({ status: 404, code: 'corpus_not_found' });
    expect(await errorOf(await answer.POST(post({ question: 'x', corpus_id: 'c2' })))).toEqual({ status: 404, code: 'corpus_not_found' });
    expect(retrieveForQuestion).not.toHaveBeenCalled();
    expect(answerTestQuestion).not.toHaveBeenCalled();
  });

  it('asks which corpus when several are open', async () => {
    expect(await errorOf(await search.POST(post({ query: 'x' })))).toEqual({ status: 400, code: 'invalid_request' });
  });

  it('rejects a malformed body', async () => {
    expect((await search.POST(post('{'))).status).toBe(400);
    expect((await search.POST(post({ query: '  ' }))).status).toBe(400);
    expect((await answer.POST(post({ question: 'x', history: [{ role: 'system', content: 'y' }] }))).status).toBe(400);
  });

  it('stops at the rate limit and at the monthly quota', async () => {
    vi.mocked(hitMcpRate).mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 12 });
    const limited = await search.POST(post({ query: 'x', corpus_id: 'c1' }));
    expect(limited.headers.get('retry-after')).toBe('12');
    expect(await errorOf(limited)).toEqual({ status: 429, code: 'rate_limited' });
    vi.mocked(checkQuota).mockResolvedValueOnce({ blocked: true } as never);
    expect(await errorOf(await search.POST(post({ query: 'x', corpus_id: 'c1' })))).toEqual({ status: 402, code: 'quota_exceeded' });
    expect(retrieveForQuestion).not.toHaveBeenCalled();
  });

  it('returns extracts, counted as a question, and full answers', async () => {
    const found = await (await search.POST(post({ query: 'x', corpus_id: 'c1' }))).json();
    expect(found).toEqual({ corpus_id: 'c1', results: [{ document_id: 'd1', document_name: 'a.pdf', content: 'Texte' }] });
    expect(recordUsageEvent).toHaveBeenCalledWith(expect.objectContaining({ organizationId: 'o1', chatbotId: 'c1', kind: 'question' }));
    const answered = await (await answer.POST(post({ question: 'x', corpus_id: 'c1' }))).json();
    expect(answered).toEqual({ corpus_id: 'c1', answer: 'Oui.', sources: ['a.pdf'], truncated: false, credits: 1 });
  });

  it('hides the detail of an unexpected error', async () => {
    vi.mocked(retrieveForQuestion).mockRejectedValueOnce(new Error('adresse interne'));
    const res = await search.POST(post({ query: 'x', corpus_id: 'c1' }));
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('adresse interne');
  });
});
