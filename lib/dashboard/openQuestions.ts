import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatbotStats, QuestionCount } from '@/lib/chat/chatbotStats';
import { answerFilename } from '@/lib/dashboard/corpusOverview';
import { logQueryError } from '@/lib/supabaseResult';
import type { Database } from '@/types/database';

/** Questions encore à compléter ; `total` compte chaque fois où elles ont été posées. */
export interface OpenQuestions {
  list: QuestionCount[];
  total: number;
}

/** Retire les questions dont la réponse a été écrite depuis l'aperçu (document au nom de la question). */
export function openQuestions(stats: Pick<ChatbotStats, 'unanswered' | 'unansweredQuestions'>, answered: ReadonlySet<string>): OpenQuestions {
  const list = stats.unanswered.filter((q) => !answered.has(answerFilename(q.question)));
  const completed = stats.unanswered.filter((q) => answered.has(answerFilename(q.question))).reduce((n, q) => n + q.count, 0);
  return { list, total: Math.max(0, stats.unansweredQuestions - completed) };
}

/** Même calcul pour plusieurs corpus, en une lecture ; null là où les chiffres n'ont pas été lus. */
export async function loadOpenQuestions(
  supabase: SupabaseClient<Database>,
  corpora: { id: string; stats: ChatbotStats | null }[]
): Promise<(OpenQuestions | null)[]> {
  const asked = corpora.filter((c) => c.stats?.unanswered.length);
  const names = asked.flatMap((c) => c.stats!.unanswered.map((q) => answerFilename(q.question)));
  const { data, error } = names.length
    ? await supabase.from('documents').select('chatbot_id, filename').in('chatbot_id', asked.map((c) => c.id)).neq('status', 'error').in('filename', [...new Set(names)])
    : { data: [], error: null };
  const documents = logQueryError('open_questions.documents_failed', { count: names.length }, data, error) ?? [];
  return corpora.map((c) => c.stats && openQuestions(c.stats, new Set(documents.filter((d) => d.chatbot_id === c.id).map((d) => d.filename))));
}
