import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import CreateCorpusDialog from '@/components/CreateCorpusDialog';
import { Card } from '@/components/ui/Card';
import ChatbotCard from '@/components/ChatbotCard';
import { ICONS } from '@/components/icons';
import { logQueryError } from '@/lib/supabaseResult';
import {
  corpusKind,
  DOCUMENT_FORMAT_LABELS,
  isCorpusKind,
  KIND_LABELS,
  type CorpusKind,
} from '@/lib/ai/corpusModels';
import type { DocumentFormat } from '@/types/database';

const KIND_ICONS: Record<CorpusKind, React.ReactNode> = {
  site: ICONS.globe,
  equipe: ICONS.index,
  analyse: ICONS.layers,
};

const FILTERS: { value: CorpusKind | null; label: string }[] = [
  { value: null, label: 'Tous' },
  { value: 'site', label: KIND_LABELS.site },
  { value: 'equipe', label: KIND_LABELS.equipe },
  { value: 'analyse', label: KIND_LABELS.analyse },
];

export default async function CorpusListPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ type?: string }> }) {
  const searchParams = await searchParamsPromise;
  const org = await getCurrentOrg();
  if (!org) notFound();

  const filter = isCorpusKind(searchParams.type) ? searchParams.type : null;

  const supabase = await createClient();
  const [chatbotsResult, customTemplatesResult] = await Promise.all([
    supabase
      .from('chatbots')
      .select('id, name, created_at, use_case, document_format')
      .eq('organization_id', org.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('custom_templates')
      .select('id, label, template')
      .eq('organization_id', org.id)
      .order('created_at', { ascending: false }),
  ]);
  const chatbots =
    logQueryError('corpus_list.chatbots_failed', { orgId: org.id }, chatbotsResult.data, chatbotsResult.error) ?? [];
  const customTemplates = logQueryError(
    'corpus_list.templates_failed',
    { orgId: org.id },
    customTemplatesResult.data,
    customTemplatesResult.error
  );

  const counts: Record<CorpusKind, number> = { site: 0, equipe: 0, analyse: 0 };
  for (const bot of chatbots) counts[corpusKind(bot.use_case)] += 1;
  const shown = filter ? chatbots.filter((bot) => corpusKind(bot.use_case) === filter) : chatbots;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Corpus</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Chaque corpus réunit des documents et la façon d&apos;y répondre : sur votre site, pour votre équipe, ou
            pour analyser vos pièces administratives.
          </p>
        </div>
        <CreateCorpusDialog organizationId={org.id} plan={org.plan} customTemplates={customTemplates ?? []} />
      </div>

      {chatbots.length > 0 && (
        <nav aria-label="Filtrer par type" className="-mx-1 flex gap-2 overflow-x-auto overflow-y-hidden px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {FILTERS.map((f) => {
            const active = f.value === filter;
            const count = f.value ? counts[f.value] : chatbots.length;
            return (
              <Link
                key={f.label}
                href={f.value ? `/dashboard/chatbots?type=${f.value}` : '/dashboard/chatbots'}
                aria-current={active ? 'page' : undefined}
                className={`flex-shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {f.label}
                <span className={`ml-1.5 ${active ? 'text-white/70' : 'text-slate-400'}`}>{count}</span>
              </Link>
            );
          })}
        </nav>
      )}

      {chatbots.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 border-dashed p-16 text-center">
          <p className="text-sm font-medium text-slate-700">Aucun corpus pour l&apos;instant</p>
          <p className="max-w-md text-sm text-slate-500">
            Créez-en un à partir d&apos;un modèle : chatbot pour votre site, assistant pour votre équipe ou
            analyseur de documents.
          </p>
        </Card>
      ) : shown.length === 0 ? (
        <Card className="border-dashed p-12 text-center text-sm text-slate-500">
          Aucun corpus de ce type pour l&apos;instant.
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((bot) => {
            const kind = corpusKind(bot.use_case);
            const format: DocumentFormat | null = bot.document_format;
            return (
              <ChatbotCard
                key={bot.id}
                id={bot.id}
                name={bot.name}
                createdAt={bot.created_at}
                icon={KIND_ICONS[kind]}
                kindLabel={KIND_LABELS[kind]}
                detail={kind === 'analyse' && format ? DOCUMENT_FORMAT_LABELS[format] : undefined}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
