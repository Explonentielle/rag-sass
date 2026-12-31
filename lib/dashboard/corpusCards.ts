import type { ChatbotStats } from '@/lib/chat/chatbotStats';
import { corpusKind, corpusTypeOf, type CorpusKind } from '@/lib/ai/corpusModels';
import { demoPhoto } from '@/lib/landing/shops';
import type { CorpusTypeId } from '@/types/database';

/** Corpus tel que ses cartes le montrent (accueil du tableau de bord et page Corpus). */
export interface CorpusCardData {
  id: string;
  name: string;
  createdAt: string;
  type: CorpusTypeId;
  kind: CorpusKind;
  isPublic: boolean;
  photo: string | null;
  /** null : chiffres non lus. */
  stats: { questions: number; unanswered: number; daily: number[] } | null;
}

export type CorpusSort = 'recent' | 'questions' | 'unanswered';

type CorpusRow = Parameters<typeof corpusTypeOf>[0] & { id: string; name: string; created_at: string; is_public: boolean; use_case: Parameters<typeof corpusKind>[0] };

export function toCorpusCard(bot: CorpusRow, stats: ChatbotStats | null, covers: Map<string, string>): CorpusCardData {
  return {
    id: bot.id,
    name: bot.name,
    createdAt: bot.created_at,
    type: corpusTypeOf(bot),
    kind: corpusKind(bot.use_case),
    isPublic: bot.is_public,
    photo: covers.get(bot.id) ?? demoPhoto(bot.id),
    stats: stats && { questions: stats.questions, unanswered: stats.unansweredQuestions, daily: stats.daily.map((d) => d.questions) },
  };
}

/** Tri des cartes ; à égalité, ou sans chiffres, le plus récent d'abord. */
export function sortCorpora(corpora: CorpusCardData[], sort: CorpusSort): CorpusCardData[] {
  const value = (c: CorpusCardData) => (sort === 'recent' || !c.stats ? 0 : c.stats[sort]);
  return [...corpora].sort((a, b) => value(b) - value(a) || b.createdAt.localeCompare(a.createdAt));
}

/** Recherche par nom, sans tenir compte des accents ni des majuscules. */
export function matchesName(name: string, query: string): boolean {
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return plain(name).includes(plain(query.trim()));
}
