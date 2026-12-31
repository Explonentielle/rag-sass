import { redirect } from 'next/navigation';
import LeadsList from '@/components/LeadsList';
import { ButtonLink } from '@/components/ui/Button';
import { isToContact, toLeadItem } from '@/lib/agent/leadItems';
import { listRecentLeads } from '@/lib/agent/leadRecords';
import { getCurrentOrg } from '@/lib/org';
import { logQueryError } from '@/lib/supabaseResult';
import { createClient } from '@/lib/supabase/server';

const MAX_LEADS = 1000;
const ALL_TIME = '1970-01-01T00:00:00Z';

// Prospects de tous les corpus de l'organisation (roadmap V2 P6.38) ; les réglages restent dans chaque corpus.
export default async function ProspectsPage({ searchParams }: { searchParams: Promise<{ corpus?: string }> }) {
  const org = await getCurrentOrg();
  if (!org) redirect('/dashboard');

  const supabase = await createClient();
  const { data, error } = await supabase.from('chatbots').select('id, name').eq('organization_id', org.id).order('name');
  const corpora = logQueryError('prospects_page.chatbots_failed', { orgId: org.id }, data, error);
  const recent = corpora ? await listRecentLeads(supabase, corpora.map((c) => c.id), ALL_TIME, MAX_LEADS).catch(() => null) : null;
  const items = recent?.leads.map((l) => toLeadItem(l, l.chatbotId)) ?? [];
  const toContact = items.filter(isToContact).length;
  const withLeads = new Set(items.map((l) => l.chatbotId));
  const { corpus } = await searchParams;

  return (
    <div className="mx-auto max-w-[84rem] space-y-8">
      <header>
        <h1 className="font-display text-[2.25rem] font-semibold leading-[1.08] tracking-[-0.025em] text-slate-900 sm:text-[2.75rem]">Prospects</h1>
        <p className="mt-3 max-w-2xl text-[1.0625rem] leading-7 text-slate-600">
          Les visiteurs intéressés repérés par tous vos corpus. Ceux qui ont laissé un email, un téléphone ou demandé un rappel sont à contacter ; les autres restent consultables sous « Sans coordonnées ».
          {items.length > 0 && (
            <strong className="font-semibold text-slate-900">
              {' '}
              {toContact.toLocaleString('fr-FR')} à contacter sur {recent!.countSince.toLocaleString('fr-FR')}.
            </strong>
          )}
        </p>
      </header>

      {recent === null ? (
        <p role="alert" className="rounded-2xl bg-slate-50 p-8 text-slate-600">La liste n’a pas pu être lue. Rechargez la page.</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-slate-50 p-8">
          <h2 className="text-xl font-semibold text-slate-900">Aucun prospect pour l’instant</h2>
          <p className="mt-2 max-w-xl text-slate-600">
            Ils arrivent ici dès qu’un visiteur demande à être recontacté ou décrit un projet. Le repérage se règle dans chaque corpus public, onglet Réglages, Prospects et intégrations.
          </p>
          <ButtonLink href="/dashboard/chatbots" variant="secondary" className="mt-5">
            Voir mes corpus
          </ButtonLink>
        </div>
      ) : (
        <>
          {recent.countSince > items.length && (
            <p className="text-sm text-slate-600">Seuls les {items.length.toLocaleString('fr-FR')} plus récents sont affichés.</p>
          )}
          <LeadsList leads={items} corpora={corpora!.filter((c) => withLeads.has(c.id))} initialCorpus={corpus && withLeads.has(corpus) ? corpus : 'all'} />
        </>
      )}
    </div>
  );
}
