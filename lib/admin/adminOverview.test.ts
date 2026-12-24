// Tests pour lib/admin/adminOverview.ts et lib/admin/openaiCosts.ts : agrégats de la page d'administration.

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/chat/chatbotStats', () => ({ loadChatbotStats: vi.fn() }));

const { summarizeUsage } = await import('./adminOverview');
const { sumCosts, loadOpenAiMonthCosts } = await import('./openaiCosts');

describe('summarizeUsage', () => {
  it('counts questions per corpus, per organization and per day, and credits of every kind', () => {
    const r = summarizeUsage([
      { organization_id: 'o1', chatbot_id: 'c1', kind: 'question', credits: 0.4, created_at: '2026-12-20T10:00:00Z' },
      { organization_id: 'o1', chatbot_id: 'c1', kind: 'question', credits: '0.6', created_at: '2026-12-20T11:00:00Z' },
      { organization_id: 'o1', chatbot_id: 'c2', kind: 'document', credits: 2, created_at: '2026-12-21T10:00:00Z' },
      { organization_id: 'o2', chatbot_id: null, kind: 'question', credits: null, created_at: '2026-12-21T10:00:00Z' },
    ]);
    expect(r.questionsByCorpus.get('c1')).toBe(2);
    expect(r.questionsByCorpus.has('c2')).toBe(false);
    expect(r.questionsByOrg.get('o1')).toBe(2);
    expect(r.questionsByOrg.get('o2')).toBe(1);
    expect(r.creditsByOrg.get('o1')).toBeCloseTo(3);
    expect(r.questionsByDay.get('2026-12-20')).toBe(2);
    expect(r.questionsByDay.get('2026-12-21')).toBe(1);
  });
});

describe('OpenAI month costs', () => {
  it('adds up the daily buckets', () => {
    const r = sumCosts([
      { data: [{ start_time: 1798761600, results: [{ amount: { value: 1.25, currency: 'usd' } }, { amount: { value: 0.75, currency: 'usd' } }] }] },
      { data: [{ start_time: 1798848000, results: [] }] },
    ]);
    expect(r.total).toBeCloseTo(2);
    expect(r.currency).toBe('usd');
    expect(r.days).toHaveLength(2);
  });

  it('says what to add when there is no admin key, without calling OpenAI', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(await loadOpenAiMonthCosts(new Date(), undefined)).toEqual({ ok: false, reason: 'no_key' });
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
