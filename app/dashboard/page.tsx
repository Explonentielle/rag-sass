import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg, getSessionUser } from '@/lib/org';
import CreateOrgForm from '@/components/CreateOrgForm';
import CreateCorpusDialog from '@/components/CreateCorpusDialog';
import OnboardingTour from '@/components/OnboardingTour';
import UsageGauge from '@/components/UsageGauge';
import { Card } from '@/components/ui/Card';
import { IconBadge, ICONS } from '@/components/icons';
import { CORPUS_TYPE_LABELS, corpusKind, corpusTypeOf, type CorpusKind } from '@/lib/ai/corpusModels';
import { getMonthlyUsage, startOfCurrentMonthDate } from '@/lib/billing/usage';
import { listConnections } from '@/lib/connectors/connections';
import { providerLabel } from '@/lib/connectors/oauthProviders';
import { addDays, formatDue, isTaskOverdue, normalizeTime, todayInParis } from '@/lib/tasks/taskDates';
import { formatCredits } from '@/lib/billing/credits';
import { PLAN_LIMITS } from '@/lib/billing/plans';
import { logQueryError } from '@/lib/supabaseResult';

const KIND_ICONS: Record<CorpusKind, React.ReactNode> = {
  site: ICONS.globe,
  equipe: ICONS.index,
  analyse: ICONS.layers,
};

function Kpi({
  icon,
  label,
  value,
  hint,
  href,
  tone = 'brand',
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
  href: string;
  tone?: 'brand' | 'green' | 'amber' | 'red';
}) {
  return (
    <Link href={href} className="block last:col-span-2 sm:last:col-span-1">
      <Card className="h-full p-4 transition-shadow hover:border-slate-300 sm:p-5">
        <IconBadge tone={tone} size="sm" spacing="mb-3">
          {icon}
        </IconBadge>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
      </Card>
    </Link>
  );
}

function Panel({
  title,
  href,
  linkLabel,
  className = '',
  children,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`flex flex-col gap-3 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {href && (
          <Link href={href} className="text-sm font-medium text-brand-700 hover:text-brand-800">
            {linkLabel ?? 'Voir tout'} →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export default async function DashboardPage() {
  const org = await getCurrentOrg();
  if (!org) return <CreateOrgForm />;

  const supabase = await createClient();
  const today = todayInParis();
  const weekEnd = addDays(today, 6);

  const [
    {
      data: { user },
    },
    chatbotsResult,
    indexedResult,
    errorResult,
    generatedCountResult,
    generatedResult,
    tasksResult,
    pendingCountResult,
    connections,
    usage,
    overageResult,
    billingResult,
    templatesResult,
  ] = await Promise.all([
    getSessionUser().then((user) => ({ data: { user } })),
    supabase
      .from('chatbots')
      .select('id, name, created_at, use_case, corpus_type, catalog_fields')
      .eq('organization_id', org.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('documents')
      .select('id, chatbots!inner(organization_id)', { count: 'exact', head: true })
      .eq('chatbots.organization_id', org.id)
      .eq('status', 'indexed'),
    supabase
      .from('documents')
      .select('id, chatbots!inner(organization_id)', { count: 'exact', head: true })
      .eq('chatbots.organization_id', org.id)
      .eq('status', 'error'),
    supabase.from('generated_documents').select('id', { count: 'exact', head: true }).eq('organization_id', org.id),
    supabase
      .from('generated_documents')
      .select('id, title, created_at, origin')
      .eq('organization_id', org.id)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('tasks')
      .select('id, title, due_date, due_time, priority')
      .eq('organization_id', org.id)
      .eq('status', 'pending')
      .lte('due_date', weekEnd)
      .order('due_date', { ascending: true })
      .limit(50),
    supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('organization_id', org.id).eq('status', 'pending'),
    listConnections(supabase, org.id),
    getMonthlyUsage(supabase, org.id),
    supabase
      .from('overage_charges')
      .select('amount_cents')
      .eq('organization_id', org.id)
      .eq('period_start', startOfCurrentMonthDate())
      .eq('status', 'succeeded'),
    supabase.from('organizations').select('overage_mode').eq('id', org.id).single(),
    supabase.from('custom_templates').select('id, label, template').eq('organization_id', org.id),
  ]);

  const chatbots = logQueryError('dashboard_page.chatbots_failed', { orgId: org.id }, chatbotsResult.data, chatbotsResult.error) ?? [];
  const generated = generatedResult.data ?? [];
  const weekTasks = (tasksResult.data ?? []).map((t) => ({ ...t, due_time: normalizeTime(t.due_time) }));
  const overdue = weekTasks.filter((t) => isTaskOverdue(t.due_date, t.due_time));
  const dueToday = weekTasks.filter((t) => t.due_date === today && !overdue.includes(t));
  const later = weekTasks.filter((t) => t.due_date !== null && t.due_date > today);
  const overageChargedCents = (overageResult.data ?? []).reduce((sum, c) => sum + c.amount_cents, 0);
  const overageMode = billingResult.data?.overage_mode ?? 'block';
  const creditLimit = PLAN_LIMITS[org.plan];
  const documentErrors = errorResult.count ?? 0;

  // Uniquement pour une toute nouvelle organisation, une fois par utilisateur.
  const showOnboarding = chatbots.length === 0 && !user?.user_metadata?.onboarding_dismissed;
  const hello = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' });

  const taskGroups = [
    { title: 'En retard', tone: 'text-danger-700', items: overdue },
    { title: "Aujourd'hui", tone: 'text-brand-700', items: dueToday },
    { title: 'Cette semaine', tone: 'text-slate-500', items: later },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm capitalize text-slate-500">{hello}</p>
          <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-900">{org.name}</h1>
        </div>
        <CreateCorpusDialog organizationId={org.id} plan={org.plan} customTemplates={templatesResult.data ?? []} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        <Kpi icon={ICONS.index} label="Corpus" value={String(chatbots.length)} href="/dashboard/chatbots" />
        <Kpi
          icon={ICONS.document}
          tone="green"
          label="Documents indexés"
          value={String(indexedResult.count ?? 0)}
          href="/dashboard/documents"
        />
        <Kpi
          icon={ICONS.layers}
          label="Documents générés"
          value={String(generatedCountResult.count ?? 0)}
          href="/dashboard/bibliotheque/generes"
        />
        <Kpi
          icon={ICONS.checkCircle}
          tone={overdue.length > 0 ? 'red' : 'amber'}
          label="Actions à mener"
          value={String(pendingCountResult.count ?? 0)}
          hint={overdue.length > 0 ? `dont ${overdue.length} en retard` : undefined}
          href="/dashboard/tasks"
        />
        <Kpi
          icon={ICONS.chart}
          label="Crédits ce mois-ci"
          value={formatCredits(usage.credits)}
          hint={creditLimit === null ? 'Sur devis' : `sur ${creditLimit.toLocaleString('fr-FR')}`}
          href="/dashboard/settings"
        />
      </div>

      {documentErrors > 0 && (
        <Link
          href="/dashboard/documents"
          className="flex items-center justify-between gap-3 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-800 hover:bg-danger-100"
        >
          <span>
            {documentErrors} document{documentErrors > 1 ? 's n’ont' : ' n’a'} pas pu être indexé{documentErrors > 1 ? 's' : ''}.
          </span>
          <span className="font-medium">Voir →</span>
        </Link>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {/* Même hauteur que la carte des crédits à côté (UsageGauge compact). */}
          <Panel
            title="Actions de la semaine"
            href="/dashboard/tasks"
            linkLabel="Toutes les actions"
            className="h-full"
          >
            <Card className="flex-1 divide-y divide-slate-100">
              {taskGroups.length === 0 ? (
                <div className="flex h-full items-center justify-center px-5 py-10 text-center text-sm text-slate-500">
                  {/* Paragraphe nécessaire : dans un conteneur flex, l'espace entre le texte et le lien disparaît. */}
                  <p>
                    Rien d&apos;urgent cette semaine.{' '}
                    <Link href="/dashboard/tasks" className="font-medium text-brand-700 hover:text-brand-800">
                      Ajouter une action
                    </Link>
                  </p>
                </div>
              ) : (
                taskGroups.map((g) => (
                  <div key={g.title} className="px-5 py-3">
                    <p className={`text-xs font-semibold uppercase tracking-wider ${g.tone}`}>
                      {g.title} · {g.items.length}
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {g.items.slice(0, 6).map((t) => (
                        <li key={t.id} className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate text-slate-800">
                            {t.priority === 'high' && <span className="mr-1 text-brass-700" aria-label="Priorité haute">●</span>}
                            {t.title}
                          </span>
                          {t.due_date && (
                            <span className="flex-shrink-0 text-xs text-slate-500">{formatDue(t.due_date, t.due_time)}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                    {g.items.length > 6 && (
                      <p className="mt-1.5 text-xs text-slate-500">et {g.items.length - 6} autre{g.items.length - 6 > 1 ? 's' : ''}</p>
                    )}
                  </div>
                ))
              )}
            </Card>
          </Panel>
        </div>

        <UsageGauge
          plan={org.plan}
          credits={usage.credits}
          transcriptionMinutes={usage.transcriptionMinutes}
          overageMode={overageMode}
          overageChargedCents={overageChargedCents}
          compact
        />
      </div>

      <Panel title="Connecteurs" href="/dashboard/connecteurs" linkLabel="Gérer">
        <Card className="p-4">
          {connections.length === 0 ? (
            <p className="text-sm text-slate-500">
              Aucun compte connecté. Branchez Google Drive, OneDrive, Dropbox, Notion ou votre agenda.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {connections.map((c) => (
                <li key={c.provider} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 font-medium text-slate-800">
                    <span className="h-2 w-2 rounded-full bg-success-500" aria-hidden />
                    {providerLabel(c.provider)}
                  </span>
                  {c.accountEmail && <span className="min-w-0 truncate text-xs text-slate-500">{c.accountEmail}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Panel>

      {/* Cartes étirées à la même hauteur, comme la rangée Actions / Crédits. */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Corpus récents" href="/dashboard/chatbots" linkLabel="Tous les corpus">
          {chatbots.length === 0 ? (
            <Card className="flex flex-1 items-center justify-center border-dashed p-8 text-center text-sm text-slate-500">
              Aucun corpus pour l&apos;instant : créez le premier avec « Nouveau corpus ».
            </Card>
          ) : (
            <Card className="flex-1 divide-y divide-slate-100">
              {chatbots.slice(0, 5).map((bot) => {
                const kind = corpusKind(bot.use_case);
                return (
                  <Link
                    key={bot.id}
                    href={`/dashboard/chatbots/${bot.id}`}
                    className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50"
                  >
                    <IconBadge size="sm" spacing="">
                      {KIND_ICONS[kind]}
                    </IconBadge>
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{bot.name}</span>
                    <span className="flex-shrink-0 text-xs text-slate-500">{CORPUS_TYPE_LABELS[corpusTypeOf(bot)]}</span>
                  </Link>
                );
              })}
            </Card>
          )}
        </Panel>

        <Panel title="Documents générés récents" href="/dashboard/bibliotheque/generes" linkLabel="Bibliothèque">
          {generated.length === 0 ? (
            <Card className="flex flex-1 items-center justify-center border-dashed p-8 text-center text-sm text-slate-500">
              Faites rédiger un compte rendu, un courrier ou une synthèse depuis la Bibliothèque ou le chat d&apos;un
              assistant.
            </Card>
          ) : (
            <Card className="flex-1 divide-y divide-slate-100">
              {generated.map((doc) => (
                <Link
                  key={doc.id}
                  href={`/dashboard/bibliotheque/generes/${doc.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50"
                >
                  <span className="min-w-0 truncate font-medium text-slate-900">{doc.title}</span>
                  <span className="flex-shrink-0 text-xs text-slate-500">
                    {new Date(doc.created_at).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })}
                  </span>
                </Link>
              ))}
            </Card>
          )}
        </Panel>
      </div>

      {showOnboarding && <OnboardingTour organizationId={org.id} />}
    </div>
  );
}
