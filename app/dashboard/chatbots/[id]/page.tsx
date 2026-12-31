import { Suspense } from 'react';
import CorpusTabsNav from '@/components/CorpusTabsNav';
import { ContentSkeleton } from '@/components/ui/Skeleton';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import PageSections from '@/components/PageSections';
import ScrollToHash from '@/components/ScrollToHash';
import CorpusHeader from '@/components/dashboard/CorpusHeader';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { coverUrl } from '@/lib/dashboard/corpusCover';
import { logQueryError } from '@/lib/supabaseResult';
import {
  corpusKind,
  DOCUMENT_FORMAT_LABELS,
  corpusTypeOf,
  resolveCorpusTab,
  type CorpusKind,
  type CorpusTab,
} from '@/lib/ai/corpusModels';
import type { ChatbotRow, TabProps } from './_tabs/shared';
import { corpusNavGroups } from './_tabs/navGroups';
import { parseListView } from '@/lib/documents/listView';
import ApercuTab from './_tabs/ApercuTab';
import KnowledgeTab from './_tabs/KnowledgeTab';
import BehaviorTab from './_tabs/BehaviorTab';
import WidgetTab from './_tabs/WidgetTab';
import AppearanceTab from './_tabs/AppearanceTab';
import LeadsTab from './_tabs/LeadsTab';
import ProspectsTab from './_tabs/ProspectsTab';
import SettingsTab from './_tabs/SettingsTab';
import CapabilitiesTab from './_tabs/CapabilitiesTab';
import FieldsTab from './_tabs/FieldsTab';
import { StatsTab, ConversationsTab, HistoryTab } from './_tabs/InsightsTabs';
import { AnalysisTab, ChatTab } from './_tabs/UseTab';

function TabContent({ tab, kind, props }: { tab: CorpusTab; kind: CorpusKind; props: TabProps }) {
  switch (tab) {
    case 'apercu':
      return <ApercuTab {...props} />;
    case 'utiliser':
      return kind === 'analyse' ? <AnalysisTab {...props} /> : <ChatTab {...props} />;
    case 'connaissances':
      return <KnowledgeTab {...props} />;
    case 'comportement':
      return <BehaviorTab {...props} />;
    case 'champs':
      return <FieldsTab {...props} />;
    case 'historique':
      return <HistoryTab {...props} />;
    case 'capacites':
      return <CapabilitiesTab {...props} />;
    case 'widget':
      return <WidgetTab {...props} />;
    case 'apparence':
      return <AppearanceTab {...props} />;
    case 'prospects':
      return <ProspectsTab {...props} />;
    case 'leads':
      return <LeadsTab {...props} />;
    case 'statistiques':
      return <StatsTab {...props} />;
    case 'conversations':
      return <ConversationsTab {...props} />;
    case 'reglages':
      return <SettingsTab {...props} />;
  }
}

export default async function CorpusPage({ params: paramsPromise, searchParams: searchParamsPromise }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; produits?: string; page?: string; par?: string; docs?: string; dpage?: string; dpar?: string; corbeille?: string; cpage?: string; cpar?: string }>;
}) {
  const params = await paramsPromise;
  const searchParams = await searchParamsPromise;
  const supabase = await createClient();

  const { data: chatbotData, error: chatbotError } = await supabase
    .from('chatbots')
    .select('*')
    .eq('id', params.id)
    .single();
  const chatbot: ChatbotRow | null = logQueryError(
    'corpus_page.chatbot_failed',
    { chatbotId: params.id },
    chatbotData,
    chatbotError
  );
  if (!chatbot) notFound();

  const [orgResult, documentsCount] = await Promise.all([
    // L'organisation du corpus, pas forcément l'organisation active : un
    // utilisateur de plusieurs organisations peut arriver ici par un lien direct.
    supabase.from('organizations').select('plan').eq('id', chatbot.organization_id).single(),
    searchParams.tab
      ? Promise.resolve(null)
      : supabase.from('documents').select('id', { count: 'exact', head: true }).eq('chatbot_id', chatbot.id),
  ]);
  const org = logQueryError(
    'corpus_page.organization_failed',
    { organizationId: chatbot.organization_id },
    orgResult.data,
    orgResult.error
  );

  const kind = corpusKind(chatbot.use_case);
  const hasDocuments = documentsCount === null ? true : (documentsCount.count ?? 0) > 0;
  const tab = resolveCorpusTab(kind, searchParams.tab, hasDocuments);
  const tabHref = (id: CorpusTab) => `/dashboard/chatbots/${chatbot.id}?tab=${id}`;
  const groups = corpusNavGroups(kind);
  const activeGroup = groups.find((g) => g.tabs.some((t) => t.id === tab)) ?? groups[0];
  const groupNav = groups.map((g) => {
    const active = g === activeGroup;
    return { id: g.id, label: g.label, href: tabHref(active ? tab : g.tabs[0].id), active };
  });

  return (
    <div className="mx-auto max-w-[84rem] space-y-6">
      <PageSections sections={groupNav} />

      <CorpusHeader
        large={tab === 'apercu'}
        testing={tab === 'utiliser'}
        corpus={{
          id: chatbot.id,
          name: chatbot.name,
          type: corpusTypeOf(chatbot),
          kind,
          format: kind === 'analyse' && chatbot.document_format ? DOCUMENT_FORMAT_LABELS[chatbot.document_format] : null,
          isPublic: chatbot.is_public,
          origins: chatbot.allowed_origins,
          photo: coverUrl(chatbot.id, chatbot.cover, (path) => getLogoPublicUrl(supabase, path)),
        }}
      />

      <CorpusTabsNav
        tabs={groupNav}
        subTabs={activeGroup.tabs.map((t) => ({ id: t.id, label: t.label, href: tabHref(t.id), active: t.id === tab }))}
      />

      <div className="pt-2">
        {/* Le contenu de l'onglet arrive en flux : en-tête et onglets s'affichent sans l'attendre. */}
        <Suspense key={tab} fallback={<ContentSkeleton />}>
          <TabContent
            tab={tab}
            kind={kind}
            props={{
              chatbot,
              plan: org?.plan ?? null,
              lists: {
                tab,
                products: parseListView({ query: searchParams.produits, page: searchParams.page, size: searchParams.par }),
                others: parseListView({ query: searchParams.docs, page: searchParams.dpage, size: searchParams.dpar }),
                trash: parseListView({ query: searchParams.corbeille, page: searchParams.cpage, size: searchParams.cpar }),
              },
            }}
          />
          <ScrollToHash />
        </Suspense>
      </div>
    </div>
  );
}
