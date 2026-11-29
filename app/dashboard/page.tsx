import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import CreateOrgForm from '@/components/CreateOrgForm';
import CreateCorpusDialog from '@/components/CreateCorpusDialog';
import { corpusKind, KIND_LABELS, type CorpusKind } from '@/lib/corpusModels';
import OnboardingTour from '@/components/OnboardingTour';
import { DocumentStatusBadge } from '@/components/DocumentStatusBadge';
import { Card } from '@/components/ui/Card';
import { IconBadge, ICONS } from '@/components/icons';
import { PROMPT_TEMPLATES } from '@/lib/prompts';
import { getMonthlyMessageCount, startOfCurrentMonthDate } from '@/lib/usage';
import { PLAN_LABELS, PLAN_LIMITS } from '@/lib/plans';
import { logQueryError } from '@/lib/supabaseResult';
import type { DocumentStatus, OrgPlan, OrgOverageMode } from '@/types/database';

const KIND_ICONS: Record<CorpusKind, React.ReactNode> = {
  site: ICONS.globe,
  equipe: ICONS.index,
  analyse: ICONS.layers,
};

export default async function DashboardPage() {
  const org = await getCurrentOrg();

  if (!org) {
    return <CreateOrgForm />;
  }

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [
    chatbotsResult,
    documentsResult,
    customTemplatesResult,
    messagesThisMonth,
    overageResult,
    orgBillingResult,
  ] = await Promise.all([
    supabase
      .from('chatbots')
      .select('id, name, created_at, use_case')
      .eq('organization_id', org.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('documents')
      .select('id, filename, status, chunk_count, uploaded_at, chatbot_id, chatbots!inner(id, name, organization_id)')
      .eq('chatbots.organization_id', org.id)
      .order('uploaded_at', { ascending: false }),
    supabase
      .from('custom_templates')
      .select('id, label, template')
      .eq('organization_id', org.id)
      .order('created_at', { ascending: false }),
    getMonthlyMessageCount(supabase, org.id),
    supabase
      .from('overage_charges')
      .select('amount_cents')
      .eq('organization_id', org.id)
      .eq('period_start', startOfCurrentMonthDate())
      .eq('status', 'succeeded'),
    supabase.from('organizations').select('overage_mode').eq('id', org.id).single(),
  ]);
  const overageChargedCents = (overageResult.data ?? []).reduce((sum, c) => sum + c.amount_cents, 0);
  const overageMode = orgBillingResult.data?.overage_mode ?? 'block';
  const chatbots = logQueryError(
    'dashboard_page.chatbots_failed',
    { orgId: org.id },
    chatbotsResult.data,
    chatbotsResult.error
  );
  const documents = logQueryError(
    'dashboard_page.documents_failed',
    { orgId: org.id },
    documentsResult.data,
    documentsResult.error
  );
  const customTemplates = logQueryError(
    'dashboard_page.templates_failed',
    { orgId: org.id },
    customTemplatesResult.data,
    customTemplatesResult.error
  );

  const allDocuments = documents ?? [];
  const recentChatbots = (chatbots ?? []).slice(0, 4);
  const recentDocuments = allDocuments.slice(0, 5);
  const stats = {
    chatbots: chatbots?.length ?? 0,
    documents: allDocuments.length,
    indexed: allDocuments.filter((d) => d.status === 'indexed').length,
    inProgress: allDocuments.filter((d) => d.status === 'pending' || d.status === 'processing')
      .length,
    errors: allDocuments.filter((d) => d.status === 'error').length,
  };
  // Only a brand-new org (no chatbot yet) and only once per user, see
  // docs/roadmap.md's onboarding tour entry. Gating on chatbots.length
  // means existing pilot orgs never see this pop up retroactively, no
  // backfill needed for the user_metadata flag.
  const showOnboarding = stats.chatbots === 0 && !user?.user_metadata?.onboarding_dismissed;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-900">{org.name}</h1>
          <p className="mt-1 text-sm text-slate-500">Vue d'ensemble de votre espace</p>
        </div>
        <CreateCorpusDialog organizationId={org.id} plan={org.plan} customTemplates={customTemplates ?? []} />
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard icon={ICONS.index} tone="brand" label="Corpus" value={stats.chatbots} />
        <StatCard
          icon={ICONS.checkCircle}
          tone="green"
          label="Documents indexés"
          value={stats.indexed}
        />
        <StatCard icon={ICONS.upload} tone="amber" label="En traitement" value={stats.inProgress} />
        <StatCard icon={ICONS.alert} tone="red" label="Erreurs" value={stats.errors} />
      </div>

      <UsageCard
        plan={org.plan}
        messagesThisMonth={messagesThisMonth}
        overageMode={overageMode}
        overageChargedCents={overageChargedCents}
      />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Corpus récents</h2>
          <Link href="/dashboard/chatbots" className="text-sm font-medium text-brand-700 hover:text-brand-800">
            Voir tous →
          </Link>
        </div>
        {recentChatbots.length === 0 ? (
          <Card className="flex flex-col items-center justify-center gap-2 border-dashed p-16 text-center">
            <p className="text-sm font-medium text-slate-600">Aucun corpus pour l'instant</p>
            <p className="text-sm text-slate-400">Créez votre premier corpus pour commencer.</p>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentChatbots.map((bot) => {
              const kind = corpusKind(bot.use_case);
              return (
                <Link key={bot.id} href={`/dashboard/chatbots/${bot.id}`} className="block">
                  <Card className="p-5 transition-shadow hover:shadow-md">
                    <IconBadge size="sm" spacing="mb-3">
                      {KIND_ICONS[kind]}
                    </IconBadge>
                    <p className="truncate font-medium text-slate-900" title={bot.name}>
                      {bot.name}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {KIND_LABELS[kind]} · {new Date(bot.created_at).toLocaleDateString('fr-FR')}
                    </p>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Documents récents</h2>
          <Link href="/dashboard/documents" className="text-sm font-medium text-brand-700 hover:text-brand-800">
            Voir tous →
          </Link>
        </div>
        <Card className="divide-y divide-slate-100">
          {recentDocuments.map((doc) => {
            const chatbot = Array.isArray(doc.chatbots) ? doc.chatbots[0] : doc.chatbots;
            return (
              <Link
                key={doc.id}
                href={`/dashboard/chatbots/${doc.chatbot_id}`}
                className="flex items-center justify-between gap-3 px-5 py-4 text-sm hover:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">{doc.filename}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    {chatbot?.name} · {new Date(doc.uploaded_at).toLocaleDateString('fr-FR')}
                  </p>
                </div>
                <div className="flex-shrink-0">
                  <DocumentStatusBadge status={doc.status as DocumentStatus} />
                </div>
              </Link>
            );
          })}
          {recentDocuments.length === 0 && (
            <div className="px-5 py-10 text-center text-sm text-slate-400">
              Aucun document uploadé pour l'instant.
            </div>
          )}
        </Card>
      </section>

      <Link href="/dashboard/templates" className="block">
        <Card className="flex items-center justify-between p-6 transition-shadow hover:shadow-md">
          <div className="flex items-center gap-4">
            <IconBadge spacing="mb-0" tone="brand">
              {ICONS.layers}
            </IconBadge>
            <div>
              <p className="font-semibold text-slate-900">
                {PROMPT_TEMPLATES.length + (customTemplates?.length ?? 0)} templates disponibles
              </p>
              <p className="text-sm text-slate-500">
                Vente, support client, immobilier, secrétariat médical...
              </p>
            </div>
          </div>
          <span className="text-sm font-medium text-brand-700">Explorer →</span>
        </Card>
      </Link>

      {showOnboarding && <OnboardingTour organizationId={org.id} />}
    </div>
  );
}

function UsageCard({
  plan,
  messagesThisMonth,
  overageMode,
  overageChargedCents,
}: {
  plan: OrgPlan;
  messagesThisMonth: number;
  overageMode: OrgOverageMode;
  overageChargedCents: number;
}) {
  const limit = PLAN_LIMITS[plan];
  const ratio = limit ? Math.min(messagesThisMonth / limit, 1) : 0;
  const over = limit !== null && messagesThisMonth > limit;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
            Messages ce mois-ci
          </span>
          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
            Plan {PLAN_LABELS[plan]}
          </span>
        </div>
        <Link href="/dashboard/plan" className="text-xs font-medium text-brand-700 hover:text-brand-800">
          Changer de plan →
        </Link>
      </div>
      <p className="mt-2 text-2xl font-semibold text-slate-900">
        {messagesThisMonth}
        {limit !== null && <span className="text-base font-normal text-slate-400"> / {limit}</span>}
      </p>
      {limit !== null ? (
        <>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${over ? 'bg-red-500' : 'bg-brand-600'}`}
              style={{ width: `${Math.max(ratio * 100, over ? 100 : 2)}%` }}
            />
          </div>
          {over && (
            <p className="mt-2 text-xs text-red-600">
              {overageMode === 'block'
                ? 'Quota dépassé : le chat est bloqué jusqu\'au mois prochain, ou passez à un palier supérieur.'
                : 'Quota dépassé : le chat continue, le dépassement est facturé automatiquement.'}
            </p>
          )}
          {overageChargedCents > 0 && (
            <p className="mt-1 text-xs text-slate-400">
              Débité ce mois-ci pour le dépassement : {(overageChargedCents / 100).toFixed(2)} €
            </p>
          )}
        </>
      ) : (
        <p className="mt-2 text-xs text-slate-400">Plan Métier : volume sur devis, pas de limite fixe.</p>
      )}
    </Card>
  );
}

function StatCard({
  icon,
  tone,
  label,
  value,
}: {
  icon: React.ReactNode;
  tone: 'brand' | 'green' | 'amber' | 'red';
  label: string;
  value: number;
}) {
  return (
    <Card className="p-5">
      <IconBadge tone={tone} size="sm" spacing="mb-3">
        {icon}
      </IconBadge>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
    </Card>
  );
}
