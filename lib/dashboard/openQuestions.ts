import { createHash } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatbotStats, QuestionCount } from '@/lib/chat/chatbotStats';
import { ANSWER_PREFIX, answerFilename } from '@/lib/dashboard/corpusOverview';
import { normalizeQuestion } from '@/lib/rag/normalizeText';
import { logQueryError } from '@/lib/supabaseResult';
import type { Database } from '@/types/database';

/** Questions encore à traiter ; `total` compte chaque fois où elles ont été posées. */
export interface OpenQuestions {
  list: QuestionCount[];
  total: number;
  /** Écartées par l'équipe, à pouvoir rétablir. */
  ignored: QuestionCount[];
}

/** Empreinte d'une question écartée, la même pour toutes ses formes regroupées par les statistiques. */
export function questionKey(corpusId: string, question: string): string {
  return createHash('sha256').update(`${corpusId}\n${normalizeQuestion(question)}`).digest('hex');
}

/** Retire les questions dont la réponse a été écrite depuis l'aperçu (document au nom de la question) et celles écartées. */
export function openQuestions(
  corpusId: string,
  stats: Pick<ChatbotStats, 'unanswered' | 'unansweredQuestions'>,
  answered: ReadonlySet<string>,
  ignoredKeys: ReadonlySet<string>
): OpenQuestions {
  const result: OpenQuestions = { list: [], total: stats.unansweredQuestions, ignored: [] };
  for (const q of stats.unanswered) {
    const isAnswered = answered.has(answerFilename(q.question));
    const isIgnored = !isAnswered && ignoredKeys.has(questionKey(corpusId, q.question));
    if (!isAnswered && !isIgnored) result.list.push(q);
    else result.total -= q.count;
    if (isIgnored) result.ignored.push(q);
  }
  return result;
}

/** Même calcul pour plusieurs corpus ; null là où les chiffres n'ont pas été lus. */
export async function loadOpenQuestions(
  supabase: SupabaseClient<Database>,
  corpora: { id: string; stats: ChatbotStats | null }[]
): Promise<(OpenQuestions | null)[]> {
  const ids = corpora.filter((c) => c.stats?.unanswered.length).map((c) => c.id);
  const [answers, ignored] = ids.length
    ? await Promise.all([
        supabase.from('documents').select('chatbot_id, filename').in('chatbot_id', ids).neq('status', 'error').like('filename', `${ANSWER_PREFIX}%`).order('uploaded_at', { ascending: false }),
        supabase.from('ignored_questions').select('chatbot_id, question_key').in('chatbot_id', ids).order('created_at', { ascending: false }),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];
  const documents = logQueryError('open_questions.documents_failed', { count: ids.length }, answers.data, answers.error) ?? [];
  const keys = new Set((logQueryError('open_questions.ignored_failed', { count: ids.length }, ignored.data, ignored.error) ?? []).map((r) => r.question_key));
  return corpora.map((c) => c.stats && openQuestions(c.id, c.stats, new Set(documents.filter((d) => d.chatbot_id === c.id).map((d) => d.filename)), keys));
}
