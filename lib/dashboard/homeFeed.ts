import type { QuestionCount } from '@/lib/chat/chatbotStats';

/** Question restée sans réponse, avec le corpus où elle a été posée. */
export interface HomeQuestion extends QuestionCount {
  corpusId: string;
  corpusName: string;
}

/** Questions sans réponse de tous les corpus : les plus posées d'abord, puis les plus récentes. */
export function mergeUnanswered(corpora: { id: string; name: string; unanswered: QuestionCount[] }[], limit: number): HomeQuestion[] {
  return corpora
    .flatMap((c) => c.unanswered.map((q) => ({ ...q, corpusId: c.id, corpusName: c.name })))
    .sort((a, b) => b.count - a.count || b.lastAskedAt.localeCompare(a.lastAskedAt))
    .slice(0, limit);
}
