import { createClient } from '@/lib/supabase/server';
import ChatbotStatsPanel from '@/components/ChatbotStatsPanel';
import SalesResultsPanel from '@/components/SalesResultsPanel';
import { loadSalesResults } from '@/lib/chat/productStats';
import ConversationsPanel from '@/components/ConversationsPanel';
import { Card } from '@/components/ui/Card';
import { listAllConversationsForChatbot } from '@/lib/chat/conversations';
import { loadChatbotStats } from '@/lib/chat/chatbotStats';
import { loadOpenQuestions } from '@/lib/dashboard/openQuestions';
import { TabSection, type TabProps } from './shared';

export async function StatsTab({ chatbot }: TabProps) {
  const supabase = await createClient();
  // Secondaires : un échec (déjà journalisé par le chargeur) ne doit pas
  // faire tomber la page. Un corpus public ne compte que les visiteurs, pour
  // que les tests de l'équipe ne faussent pas les chiffres.
  const [stats, results] = await Promise.all([
    loadChatbotStats(supabase, chatbot.id, { visitorsOnly: chatbot.is_public }).catch(() => null),
    chatbot.is_public ? loadSalesResults(supabase, chatbot.id) : null,
  ]);
  const [open] = await loadOpenQuestions(supabase, [{ id: chatbot.id, stats }]);

  return (
    <div className="space-y-10">
      {results && (
        <TabSection title="Résultats" description="Ce que votre assistant apporte à vos ventes, sur les 30 derniers jours.">
          <SalesResultsPanel results={results} conversations={stats?.conversations ?? null} />
        </TabSection>
      )}
      <TabSection
        title="Statistiques"
        description={
          chatbot.is_public
            ? 'Activité des visiteurs sur les 30 derniers jours (vos propres tests ne sont pas comptés).'
            : 'Activité sur les 30 derniers jours.'
        }
      >
        {stats && open ? (
          <ChatbotStatsPanel stats={stats} open={open} chatbotId={chatbot.id} isPublic={chatbot.is_public} useDocuments={chatbot.use_documents} />
        ) : (
          <Card className="px-5 py-6 text-center text-sm text-slate-500">Statistiques indisponibles pour le moment.</Card>
        )}
      </TabSection>
    </div>
  );
}

/** Assistant privé : statistiques et conversations dans un seul onglet « Historique ». */
export function HistoryTab(props: TabProps) {
  return (
    <div className="space-y-10">
      <StatsTab {...props} />
      <ConversationsTab {...props} />
    </div>
  );
}

export async function ConversationsTab({ chatbot }: TabProps) {
  const supabase = await createClient();
  // Lève une erreur (déjà journalisée) en cas d'échec : prise en charge par
  // app/dashboard/error.tsx.
  const conversations = await listAllConversationsForChatbot(supabase, chatbot.id);

  return (
    <TabSection
      title="Conversations"
      description={
        chatbot.is_public
          ? "Toutes les conversations, côté équipe et côté visiteurs. Utile pour retrouver et supprimer la conversation d'un visiteur à sa demande (RGPD)."
          : "Toutes les conversations de l'équipe avec ce corpus."
      }
    >
      <ConversationsPanel chatbotId={chatbot.id} organizationId={chatbot.organization_id} initialConversations={conversations} />
    </TabSection>
  );
}
