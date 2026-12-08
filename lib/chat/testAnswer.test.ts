// Tests pour lib/chat/testAnswer.ts : réponse d'essai d'un corpus pour l'outil MCP ask_corpus (item 107).

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/ai/openai', () => ({
  rewriteQuery: vi.fn(async () => ({ semanticQuery: 'circuit Maroc 8 jours', keywordQuery: 'circuit Maroc', isSmallTalk: false, agentIntent: 'aucun' })),
  embedText: vi.fn(async () => [0.1, 0.2]),
  rerankChunks: vi.fn(async (_q: string, chunks: unknown[]) => chunks.slice(0, 1)),
  streamAnswer: vi.fn(async function* () {
    yield 'Voici un circuit ';
    yield 'au Maroc.';
    return { truncated: false };
  }),
}));
vi.mock('@/lib/rag/elasticsearch', () => ({
  hybridSearch: vi.fn(async () => [
    { content: 'Document : Circuit Maroc\n- Prix : 576 €', document_id: 'd1', document_filename: 'Circuit Maroc.md', chunk_index: 0, score: 0.0327 },
    { content: 'Jour 3 : désert de Merzouga.', document_id: 'd1', document_filename: 'Circuit Maroc.md', chunk_index: 2, score: 0.0161 },
  ]),
}));
vi.mock('@/lib/billing/usage', () => ({ recordUsageEvent: vi.fn(async () => {}) }));

const { answerTestQuestion, formatTrace } = await import('./testAnswer');
const { streamAnswer } = await import('@/lib/ai/openai');
const { recordUsageEvent } = await import('@/lib/billing/usage');

const corpus = {
  id: 'c2',
  organizationId: 'org1',
  name: 'Site',
  useCase: 'site_widget' as const,
  systemPromptTemplate: 'Tu es le conseiller voyage du site.',
  useDocuments: true,
};

describe('answerTestQuestion', () => {
  it('runs the same pipeline as the chat, with the public rule for a site corpus and without any tool', async () => {
    const res = await answerTestQuestion({} as never, corpus, 'Un circuit au Maroc ?');

    expect(res.answer).toBe('Voici un circuit au Maroc.');
    expect(res.sources).toEqual(['Circuit Maroc.md']);
    expect(res.trace.candidates).toHaveLength(2);
    expect(res.trace.kept).toEqual([{ filename: 'Circuit Maroc.md', chunkIndex: 0 }]);

    const params = vi.mocked(streamAnswer).mock.calls[0][0];
    expect(params.systemPrompt).toContain('Tu es le conseiller voyage du site.');
    expect(params.tools).toBeUndefined();
    expect(params.question).toContain('Prix : 576 €');
    expect(recordUsageEvent).toHaveBeenCalledWith(expect.objectContaining({ organizationId: 'org1', chatbotId: 'c2', kind: 'question' }));
  });

  it('describes each step of the search in the trace', async () => {
    const res = await answerTestQuestion({} as never, corpus, 'Un circuit au Maroc ?');
    const trace = formatTrace(res.trace);
    expect(trace).toContain('mots-clés « circuit Maroc »');
    expect(trace).toContain('1. Circuit Maroc.md #0 (score 0.0327)');
    expect(trace).toContain('Gardés après le tri par pertinence (1) : Circuit Maroc.md #0.');
  });
});
