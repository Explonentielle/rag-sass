import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatbotUseCase, Database } from '@/types/database';
import { streamAnswer, type ChatTurn } from '@/lib/ai/openai';
import { buildSystemPrompt, buildUserMessage } from '@/lib/ai/prompts';
import type { RetrievedChunk } from '@/lib/rag/elasticsearch';
import { answerSources, retrievalNote, retrieveForQuestion } from '@/lib/rag/retrieve';
import { loadAnswerSteps, type ThinkStep } from '@/lib/chat/answerSteps';
import { formatSeconds, type SearchTimings } from '@/lib/chat/answerTimings';
import { describeCriteria } from '@/lib/rag/facets';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { recordUsageEvent } from '@/lib/billing/usage';
import { creditsForTokens } from '@/lib/billing/credits';

// Réponse d'essai d'un corpus (docs/roadmap.md item 107), pour régler un bot
// depuis un outil IA (MCP `ask_corpus`) : même pipeline que le chat (même
// reformulation, même recherche hybride, même tri, même pré-prompt, règle du
// widget public pour un corpus Site web), mais sans aucun outil qui agit
// (courriel, tâches, agenda, documents générés) et sans conversation
// enregistrée : un essai ne laisse aucune trace dans l'historique ni les
// statistiques. Les crédits sont décomptés comme une question.

export interface TestCorpus {
  id: string;
  organizationId: string;
  name: string;
  useCase: ChatbotUseCase;
  systemPromptTemplate: string;
  useDocuments: boolean;
}

export interface TestAnswerTrace {
  semanticQuery: string;
  keywordQuery: string;
  isSmallTalk: boolean;
  agentIntent: string;
  catalog?: { requested: string; applied: string; relaxed: string[]; total: number; cards: string[] } | null;
  candidates: { filename: string; chunkIndex: number; score: number; preview: string }[];
  kept: { filename: string; chunkIndex: number }[];
  credits: number;
  /** Durée des étapes de recherche, en millisecondes (roadmap V2 P3.36). */
  timings?: SearchTimings;
}

export interface TestAnswer {
  answer: string;
  sources: string[];
  truncated: boolean;
  trace: TestAnswerTrace;
}

const PREVIEW_CHARS = 160;

export async function answerTestQuestion(
  admin: SupabaseClient<Database>,
  corpus: TestCorpus,
  question: string,
  history: ChatTurn[] = []
): Promise<TestAnswer> {
  return withUsageMeter(async () => {
    // Un analyseur répond toujours à partir de ses documents, comme dans le chat.
    const useDocuments = corpus.useDocuments || corpus.useCase === 'paperwork_digitizer';
    const trace: TestAnswerTrace = {
      semanticQuery: question,
      keywordQuery: question,
      isSmallTalk: false,
      agentIntent: 'aucun',
      candidates: [],
      kept: [],
      credits: 0,
    };

    let chunks: RetrievedChunk[] = [];
    let note: string | null = null;
    let referencedIds: string[] = [];
    let think: ThinkStep | undefined;
    if (useDocuments) {
      const retrieval = await retrieveForQuestion({
        client: admin,
        organizationId: corpus.organizationId,
        chatbotId: corpus.id,
        question,
        history,
      });
      const { rewritten, candidates, catalog } = retrieval;
      chunks = retrieval.chunks;
      note = retrievalNote({ catalog, referenced: retrieval.referenced });
      referencedIds = retrieval.referencedIds;
      think = retrieval.steps.think;
      trace.timings = retrieval.timings;
      trace.semanticQuery = rewritten.semanticQuery;
      trace.keywordQuery = rewritten.keywordQuery;
      trace.isSmallTalk = rewritten.isSmallTalk;
      trace.agentIntent = rewritten.agentIntent ?? 'aucun';
      trace.catalog = catalog && {
        requested: describeCriteria(catalog.requested, catalog.fields),
        applied: describeCriteria(catalog.applied, catalog.fields),
        relaxed: catalog.relaxed,
        total: catalog.total,
        cards: catalog.cards.map((c) => c.document_filename),
      };
      trace.candidates = candidates.map((c) => ({
        filename: c.document_filename,
        chunkIndex: c.chunk_index,
        score: Math.round(c.score * 10000) / 10000,
        preview: c.content.replace(/\s+/g, ' ').slice(0, PREVIEW_CHARS),
      }));
      trace.kept = chunks
        .slice(catalog?.cards.length ?? 0)
        .map((c) => ({ filename: c.document_filename, chunkIndex: c.chunk_index }));
    }

    const systemPrompt = buildSystemPrompt({
      systemPromptTemplate: corpus.systemPromptTemplate,
      useDocuments,
      publicScope: corpus.useCase === 'site_widget',
    });
    const gen = streamAnswer({
      systemPrompt,
      history,
      question: buildUserMessage({ question, contextChunks: chunks, useDocuments, catalogNote: note }),
      cacheKey: `chatbot:${corpus.id}`,
      think: think ?? (await loadAnswerSteps(admin, corpus.id)).think,
    });
    let answer = '';
    let step = await gen.next();
    while (!step.done) {
      answer += step.value;
      step = await gen.next();
    }

    const usage = currentUsage();
    await recordUsageEvent({ organizationId: corpus.organizationId, chatbotId: corpus.id, kind: 'question', usage });
    trace.credits = usage ? creditsForTokens(usage.inputTokens, usage.outputTokens, 'question') : 0;

    return {
      answer,
      sources: answerSources(chunks, referencedIds, answer),
      truncated: step.value.truncated,
      trace,
    };
  });
}

function catalogTraceLine(catalog: NonNullable<TestAnswerTrace['catalog']>): string {
  const relaxed = catalog.relaxed.length ? ` ; élargie sans ${catalog.relaxed.join(', ')} (${catalog.applied || 'aucun critère'})` : '';
  const cards = catalog.cards.length ? ` : ${catalog.cards.join(', ')}` : '';
  return `Recherche structurée : critères « ${catalog.requested} »${relaxed} ; ${catalog.total} fiche(s), ${catalog.cards.length} donnée(s)${cards}.`;
}

/** Le détail d'un essai, en texte lisible par l'outil IA qui règle le bot. */
export function formatTrace(trace: TestAnswerTrace): string {
  const lines = [
    `Reformulation : sens « ${trace.semanticQuery} » ; mots-clés « ${trace.keywordQuery} »${trace.isSmallTalk ? ' ; échange de politesse' : ''} ; intention ${trace.agentIntent}.`,
    ...(trace.catalog ? [catalogTraceLine(trace.catalog)] : []),
    `Candidats de la recherche hybride (${trace.candidates.length}) :`,
    ...trace.candidates.map((c, i) => `  ${i + 1}. ${c.filename} #${c.chunkIndex} (score ${c.score}) : ${c.preview}`),
    `Gardés après le tri par pertinence (${trace.kept.length}) : ${trace.kept.map((k) => `${k.filename} #${k.chunkIndex}`).join(', ') || 'aucun'}.`,
    ...(trace.timings ? [`Durées : comprendre ${formatSeconds(trace.timings.understand)}, chercher ${formatSeconds(trace.timings.search)}, trier ${trace.timings.sort === null ? 'sauté' : formatSeconds(trace.timings.sort)}.`] : []),
    `Crédits consommés : ${trace.credits}.`,
  ];
  return lines.join('\n');
}
