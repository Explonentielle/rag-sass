import CorpusOverview, { CorpusSteps } from '@/components/dashboard/CorpusOverview';
import { isToContact, toLeadItem } from '@/lib/agent/leadItems';
import { listRecentLeads } from '@/lib/agent/leadRecords';
import { corpusKind } from '@/lib/ai/corpusModels';
import { loadChatbotStats } from '@/lib/chat/chatbotStats';
import { corpusSteps } from '@/lib/dashboard/corpusOverview';
import { loadOpenQuestions } from '@/lib/dashboard/openQuestions';
import { logQueryError } from '@/lib/supabaseResult';
import { createClient } from '@/lib/supabase/server';
import type { TabProps } from './shared';

const DAYS = 7;
const LEADS_READ = 200;
const LEADS_SHOWN = 4;

/** Premier onglet : la semaine du corpus, ou les étapes restantes tant qu'un corpus public n'est pas en ligne. */
export default async function ApercuTab({ chatbot }: TabProps) {
  const supabase = await createClient();
  const isSite = corpusKind(chatbot.use_case) === 'site';

  if (isSite && !chatbot.is_public) {
    const [documents, conversations] = await Promise.all([
      supabase.from('documents').select('id', { count: 'exact', head: true }).eq('chatbot_id', chatbot.id).eq('status', 'indexed'),
      supabase.from('conversations').select('id', { count: 'exact', head: true }).eq('chatbot_id', chatbot.id),
    ]);
    logQueryError('corpus_overview.documents_failed', { chatbotId: chatbot.id }, null, documents.error);
    logQueryError('corpus_overview.conversations_failed', { chatbotId: chatbot.id }, null, conversations.error);
    return (
      <CorpusSteps
        base={`/dashboard/chatbots/${chatbot.id}`}
        steps={corpusSteps({
          documents: documents.count ?? 0,
          conversations: conversations.count ?? 0,
          welcomed: !!chatbot.welcome_message || !!chatbot.suggested_questions?.length,
        })}
      />
    );
  }

  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString();
  const [stats, recent] = await Promise.all([
    loadChatbotStats(supabase, chatbot.id, { visitorsOnly: chatbot.is_public, days: DAYS }).catch(() => null),
    isSite ? listRecentLeads(supabase, [chatbot.id], since, LEADS_READ).catch(() => null) : undefined,
  ]);

  const [open] = await loadOpenQuestions(supabase, [{ id: chatbot.id, stats }]);
  const toContact = recent?.leads.map((l) => toLeadItem(l, chatbot.id)).filter(isToContact) ?? [];
  return (
    <CorpusOverview
      corpusId={chatbot.id}
      isPublic={chatbot.is_public}
      statsTab={isSite ? 'statistiques' : 'historique'}
      stats={stats}
      missing={chatbot.use_documents ? (open?.list ?? []) : null}
      leads={
        recent && {
          toContactThisWeek: toContact.filter((l) => new Date(l.createdAt) >= new Date(since)).length,
          thisWeek: recent.countSince,
          toContact: toContact.slice(0, LEADS_SHOWN),
        }
      }
    />
  );
}
