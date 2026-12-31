import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import CreateCorpusDialog from '@/components/CreateCorpusDialog';
import CorpusGrid from '@/components/dashboard/CorpusGrid';
import { logQueryError } from '@/lib/supabaseResult';
import { CORPUS_MODELS, corpusTypeOf } from '@/lib/ai/corpusModels';
import { loadChatbotStats } from '@/lib/chat/chatbotStats';
import { toCorpusCard } from '@/lib/dashboard/corpusCards';
import { loadCoverUrls } from '@/lib/dashboard/corpusCoverStore';
import type { CorpusTypeId } from '@/types/database';

const STATS_DAYS = 7;
// Un chargement de messages par corpus : au-delà, la carte s'affiche sans chiffres.
const STATS_CORPUS_MAX = 24;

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
      .select('id, name, created_at, use_case, corpus_type, catalog_fields, is_public')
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
  const covers = await loadCoverUrls(supabase, shown.map((bot) => bot.id));
  const cards = await Promise.all(
    shown.map(async (bot, i) =>
      toCorpusCard(
        bot,
        i < STATS_CORPUS_MAX ? await loadChatbotStats(supabase, bot.id, { visitorsOnly: bot.is_public, days: STATS_DAYS }).catch(() => null) : null,
        covers
      )
    )
  );
  // Un type sans corpus n'a rien à filtrer ; le filtre en cours reste visible.
  const filters = FILTERS.filter((f) => !f.value || counts[f.value] > 0 || f.value === filter);

  return (
    <div className="mx-auto max-w-[84rem] space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <h1 className="font-display text-[2.25rem] font-semibold leading-[1.08] tracking-[-0.025em] text-slate-900 sm:text-[2.75rem]">Corpus</h1>
          <p className="mt-3 max-w-2xl text-[1.0625rem] leading-7 text-slate-600">
            Chaque corpus réunit des documents et la façon d&apos;y répondre : sur votre site, pour votre équipe, ou
            pour analyser vos pièces administratives.
          </p>
        </div>
        <CreateCorpusDialog organizationId={org.id} plan={org.plan} customTemplates={customTemplates ?? []} />
      </header>

      {filters.length > 2 && (
        <nav aria-label="Filtrer par type" className="-mx-1 flex gap-2 overflow-x-auto overflow-y-hidden px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {filters.map((f) => {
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
        <div className="rounded-2xl bg-slate-50 p-8">
          <h2 className="text-xl font-semibold text-slate-900">Aucun corpus pour l&apos;instant</h2>
          <p className="mt-2 max-w-xl text-slate-600">
            Créez-en un selon votre usage : catalogue produits, site et FAQ, documents internes ou analyse de documents.
          </p>
        </div>
      ) : cards.length === 0 ? (
        <p className="rounded-2xl bg-slate-50 p-8 text-slate-600">Aucun corpus de ce type pour l&apos;instant.</p>
      ) : (
        <CorpusGrid key={filter ?? 'tous'} corpora={cards} />
      )}
    </div>
  );
}
