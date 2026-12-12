import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import CreateCorpusDialog from '@/components/CreateCorpusDialog';
import { Card } from '@/components/ui/Card';
import ChatbotCard from '@/components/ChatbotCard';
import { ICONS } from '@/components/icons';
import { logQueryError } from '@/lib/supabaseResult';
import { CORPUS_MODELS, CORPUS_TYPE_LABELS, corpusTypeOf, DOCUMENT_FORMAT_LABELS } from '@/lib/ai/corpusModels';
import type { CorpusTypeId, DocumentFormat } from '@/types/database';
import { Eyebrow } from '@/components/ui/Page';

const TYPE_ICONS: Record<CorpusTypeId, React.ReactNode> = {
  catalogue: ICONS.grid,
  site: ICONS.globe,
  equipe: ICONS.index,
  analyse: ICONS.layers,
};

const FILTERS: { value: CorpusTypeId | null; label: string }[] = [
  { value: null, label: 'Tous' },
  ...CORPUS_MODELS.map((m) => ({ value: m.id, label: m.label })),
];

function isCorpusType(value: unknown): value is CorpusTypeId {
  return CORPUS_MODELS.some((m) => m.id === value);
}

export default async function CorpusListPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ type?: string }> }) {
  const searchParams = await searchParamsPromise;
  const org = await getCurrentOrg();
  if (!org) notFound();

  const filter = isCorpusType(searchParams.type) ? searchParams.type : null;

  const supabase = await createClient();
  const [chatbotsResult, customTemplatesResult] = await Promise.all([
    supabase
      .from('chatbots')
      .select('id, name, created_at, use_case, document_format, corpus_type, catalog_fields')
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

  const counts: Record<CorpusTypeId, number> = { catalogue: 0, site: 0, equipe: 0, analyse: 0 };
  for (const bot of chatbots) counts[corpusTypeOf(bot)] += 1;
  const shown = filter ? chatbots.filter((bot) => corpusTypeOf(bot) === filter) : chatbots;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>Espace de travail</Eyebrow>
          <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.1] tracking-[-0.035em] text-slate-900 sm:text-[2.5rem]">Corpus</h1>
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
                <span className={`ml-1.5 ${active ? 'text-white/70' : 'text-slate-500'}`}>{count}</span>
              </Link>
            );
          })}
        </nav>
      )}

      {chatbots.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 border-dashed p-16 text-center">
          <p className="text-sm font-medium text-slate-700">Aucun corpus pour l&apos;instant</p>
          <p className="max-w-md text-sm text-slate-500">
            Créez-en un selon votre usage : catalogue produits, site et FAQ, documents internes ou analyse de
            documents.
          </p>
        </Card>
      ) : shown.length === 0 ? (
        <Card className="border-dashed p-12 text-center text-sm text-slate-500">
          Aucun corpus de ce type pour l&apos;instant.
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((bot) => {
            const type = corpusTypeOf(bot);
            const format: DocumentFormat | null = bot.document_format;
            return (
              <ChatbotCard
                key={bot.id}
                id={bot.id}
                name={bot.name}
                createdAt={bot.created_at}
                icon={TYPE_ICONS[type]}
                kindLabel={CORPUS_TYPE_LABELS[type]}
                detail={type === 'analyse' && format ? DOCUMENT_FORMAT_LABELS[format] : undefined}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
