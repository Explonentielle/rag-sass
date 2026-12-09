import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import PageSections from '@/components/PageSections';
import { ButtonLink } from '@/components/ui/Button';
import { IconBadge, ICONS } from '@/components/icons';
import { logQueryError } from '@/lib/supabaseResult';
import {
  corpusKind,
  corpusTabs,
  DOCUMENT_FORMAT_LABELS,
  CORPUS_TYPE_LABELS,
  corpusTypeOf,
  resolveCorpusTab,
  type CorpusKind,
  type CorpusTab,
} from '@/lib/ai/corpusModels';
import type { ChatbotRow, TabProps } from './_tabs/shared';
import KnowledgeTab from './_tabs/KnowledgeTab';
import BehaviorTab from './_tabs/BehaviorTab';
import WidgetTab from './_tabs/WidgetTab';
import LeadsTab from './_tabs/LeadsTab';
import SettingsTab from './_tabs/SettingsTab';
import CapabilitiesTab from './_tabs/CapabilitiesTab';
import FieldsTab from './_tabs/FieldsTab';
import { StatsTab, ConversationsTab, HistoryTab } from './_tabs/InsightsTabs';
import { AnalysisTab, ChatTab } from './_tabs/UseTab';

const KIND_ICONS: Record<CorpusKind, React.ReactNode> = {
  site: ICONS.globe,
  equipe: ICONS.index,
  analyse: ICONS.layers,
};

function TabContent({ tab, kind, props }: { tab: CorpusTab; kind: CorpusKind; props: TabProps }) {
  switch (tab) {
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
  searchParams: Promise<{ tab?: string }>;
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
  const tabs = corpusTabs(kind);
  const hasDocuments = documentsCount === null ? true : (documentsCount.count ?? 0) > 0;
  const tab = resolveCorpusTab(kind, searchParams.tab, hasDocuments);
  const tabHref = (id: CorpusTab) => `/dashboard/chatbots/${chatbot.id}?tab=${id}`;

  return (
    <div className="space-y-6">
      <PageSections
        sections={tabs.map((t) => ({ id: t.id, label: t.label, href: tabHref(t.id), active: t.id === tab }))}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <IconBadge spacing="">{KIND_ICONS[kind]}</IconBadge>
          <div className="min-w-0">
            <Link href="/dashboard/chatbots" className="text-sm text-slate-500 hover:text-slate-700">
              ← Corpus
            </Link>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-slate-900">{chatbot.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-slate-500">
              <span>{CORPUS_TYPE_LABELS[corpusTypeOf(chatbot)]}</span>
              {kind === 'analyse' && chatbot.document_format && (
                <>
                  <span aria-hidden>·</span>
                  <span>{DOCUMENT_FORMAT_LABELS[chatbot.document_format]}</span>
                </>
              )}
              {kind === 'site' && (
                <>
                  <span aria-hidden>·</span>
                  <span className={chatbot.is_public ? 'text-emerald-700' : undefined}>
                    {chatbot.is_public ? 'Widget publié' : 'Widget non publié'}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>
        {kind === 'analyse' ? (
          <a
            href={`/api/chatbots/${chatbot.id}/export`}
            className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm hover:border-slate-900"
          >
            Exporter en CSV
          </a>
        ) : (
          <ButtonLink href={`/dashboard/chatbots/${chatbot.id}/chat`} variant="secondary">
            Ouvrir le chat
          </ButtonLink>
        )}
      </div>

      <nav aria-label="Onglets du corpus" className="-mx-4 overflow-x-auto overflow-y-hidden border-b border-slate-200 px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        <ul className="flex min-w-max gap-1">
          {tabs.map((t) => {
            const active = t.id === tab;
            return (
              <li key={t.id}>
                <Link
                  href={tabHref(t.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`-mb-px block border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? 'border-brand-500 text-slate-900'
                      : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="pt-2">
        <TabContent tab={tab} kind={kind} props={{ chatbot, plan: org?.plan ?? null }} />
      </div>
    </div>
  );
}
