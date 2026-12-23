import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg, getSessionUser } from '@/lib/org';
import CreateOrgForm from '@/components/CreateOrgForm';
import CreateCorpusDialog from '@/components/CreateCorpusDialog';
import OnboardingTour from '@/components/OnboardingTour';
import UsageGauge from '@/components/UsageGauge';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader, Stat } from '@/components/ui/Page';
import { CORPUS_TYPE_LABELS, corpusKind, corpusTypeOf } from '@/lib/ai/corpusModels';
import { CorpusTypeBadge } from '@/components/icons';
import { loadChatbotStats, type ChatbotStats } from '@/lib/chat/chatbotStats';
import { getMonthlyUsage, startOfCurrentMonthDate } from '@/lib/billing/usage';
import { addDays, formatDue, isTaskOverdue, normalizeTime, todayInParis } from '@/lib/tasks/taskDates';
import { logQueryError } from '@/lib/supabaseResult';
import { createPendingOrg } from '@/lib/auth/pendingOrg';

// Fenêtre courte : l'accueil montre ce qui demande une action maintenant.
const ATTENTION_DAYS = 7;
// Multiple de 2 et de 3 : la grille reste pleine sur 2 comme sur 3 colonnes (P6.13).
const CORPUS_SHOWN = 6;

function plural(n: number, word: string, pluralWord = `${word}s`) {
  return `${n.toLocaleString('fr-FR')} ${n > 1 ? pluralWord : word}`;
}

function fr(n: number) {
  return n.toLocaleString('fr-FR');
}

interface TodoItem {
  key: string;
  href: string;
  strong: string;
  rest?: string;
  action: string;
  tone: 'brass' | 'danger';
}

export default async function DashboardPage() {
  const org = await getCurrentOrg();
  const supabase = await createClient();
  if (!org) {
    // Nom saisi à l'inscription par email : l'organisation est créée sans le redemander (roadmap V2 P6.20).
    const pending = await createPendingOrg(supabase, await getSessionUser());
    // Nouvelle requête : la liste des organisations de celle-ci est déjà en cache (lib/org.ts).
    if (pending.status === 'created') redirect('/dashboard');
    if (pending.status === 'failed') return <CreateOrgForm initialName={pending.name} initialError={pending.error} />;
    return <CreateOrgForm />;
  }

  const today = todayInParis();
  const weekEnd = addDays(today, 6);

  const [user, chatbotsResult, errorResult, tasksResult, usage, overageResult, billingResult, templatesResult] =
    await Promise.all([
      getSessionUser(),
      supabase
        .from('chatbots')
        .select('id, name, created_at, use_case, corpus_type, catalog_fields, is_public')
        .eq('organization_id', org.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('documents')
        .select('id, chatbots!inner(organization_id)', { count: 'exact', head: true })
        .eq('chatbots.organization_id', org.id)
        .eq('status', 'error'),
      supabase
        .from('tasks')
        .select('id, title, due_date, due_time, priority')
        .eq('organization_id', org.id)
        .eq('status', 'pending')
        .lte('due_date', weekEnd)
        .order('due_date', { ascending: true })
        .limit(50),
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
  const shown = chatbots.slice(0, CORPUS_SHOWN);
  // Mêmes chiffres que l'onglet Statistiques (sur 7 jours) ; un échec, déjà
  // journalisé par le chargeur, laisse simplement la carte sans chiffres.
  const stats: (ChatbotStats | null)[] = await Promise.all(
    shown.map((bot) =>
      loadChatbotStats(supabase, bot.id, { visitorsOnly: bot.is_public, days: ATTENTION_DAYS }).catch(() => null)
    )
  );

  const weekTasks = (tasksResult.data ?? []).map((t) => ({ ...t, due_time: normalizeTime(t.due_time) }));
  const overdue = weekTasks.filter((t) => isTaskOverdue(t.due_date, t.due_time));
  const overageChargedCents = (overageResult.data ?? []).reduce((sum, c) => sum + c.amount_cents, 0);
  const overageMode = billingResult.data?.overage_mode ?? 'block';
  const documentErrors = errorResult.count ?? 0;

  // Uniquement pour une toute nouvelle organisation, une fois par utilisateur.
  const showOnboarding = chatbots.length === 0 && !user?.user_metadata?.onboarding_dismissed;
  const hello = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' });

  const todo: TodoItem[] = [];
  shown.forEach((bot, i) => {
    const unanswered = stats[i]?.unansweredQuestions ?? 0;
    if (unanswered > 0) {
      todo.push({
        key: `unanswered-${bot.id}`,
        href: `/dashboard/chatbots/${bot.id}?tab=statistiques`,
        strong: plural(unanswered, 'question sans réponse', 'questions sans réponse'),
        rest: `dans « ${bot.name} » ces 7 derniers jours`,
        action: 'Les voir',
        tone: 'brass',
      });
    }
  });
  if (overdue.length > 0) {
    todo.push({
      key: 'overdue',
      href: '/dashboard/tasks',
      strong: plural(overdue.length, 'action en retard', 'actions en retard'),
      rest: overdue.length === 1 ? `: « ${overdue[0].title} »` : `, dont « ${overdue[0].title} »`,
      action: 'Ouvrir',
      tone: 'brass',
    });
  }
  if (documentErrors > 0) {
    todo.push({
      key: 'errors',
      href: '/dashboard/documents',
      strong: documentErrors > 1 ? `${documentErrors} documents illisibles` : '1 document illisible',
      rest: ': le corpus ne peut pas s’en servir',
      action: 'Voir',
      tone: 'danger',
    });
  }

  const sum = (pick: (st: ChatbotStats) => number) => stats.reduce((total, st) => total + (st ? pick(st) : 0), 0);
  const hasStats = stats.some((st) => st !== null);
  const count = todo.length;
  // Courbe des 7 jours : questions de tous les corpus affichés, jour par jour.
  const trend = Array.from({ length: ATTENTION_DAYS }, (_, day) =>
    stats.reduce((total, st) => total + (st?.daily[day]?.questions ?? 0), 0)
  );
  const unanswered = sum((st) => st.unansweredQuestions);
  const online = chatbots.filter((bot) => corpusKind(bot.use_case) === 'site' && bot.is_public).length;

  const TODO_ICONS: Record<TodoItem['tone'], React.ReactNode> = {
    brass: <path d="M4 5h16v11H9l-5 4zM12 8v3M12 13.5v.5" />,
    danger: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6M12 16.5v.5" />
      </>
    ),
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={
          <>
            <span className="capitalize">{hello}</span> · {org.name}
          </>
        }
        title="Bonjour, voici votre semaine"
        description={
          online > 0 ? (
            <span className="inline-flex h-7 items-center gap-2 rounded-full bg-success-50 px-3 text-xs font-semibold text-success-700">
              <span aria-hidden className="relative flex h-2 w-2">
                <span className="absolute inset-0 rounded-full bg-success-500 opacity-60 motion-safe:animate-ping" />
                <span className="relative h-2 w-2 rounded-full bg-success-500" />
              </span>
              {plural(online, 'corpus en ligne', 'corpus en ligne')} sur vos sites
            </span>
          ) : undefined
        }
        actions={<CreateCorpusDialog organizationId={org.id} plan={org.plan} customTemplates={templatesResult.data ?? []} />}
      />

      {hasStats && (
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat value={fr(sum((st) => st.questions))} label="Questions de clients, 7 jours" trend={trend} />
          <Stat value={fr(unanswered)} label="Restées sans réponse" tone={unanswered > 0 ? 'brass' : 'ink'} />
          <Stat value={fr(sum((st) => st.thumbsDown))} label="Avis négatifs" />
          <Stat value={fr(overdue.length)} label="Actions en retard" tone={overdue.length > 0 ? 'brass' : 'ink'} />
        </dl>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(18rem,1fr)]">
        <section aria-labelledby="todo-title" className="rounded-2xl border border-slate-200 bg-white">
          <h2 id="todo-title" className="flex items-center gap-2 px-5 pb-3 pt-4 font-display text-lg font-bold text-slate-900">
            À traiter
            {count > 0 && <span className="rounded-full bg-brass-50 px-2 text-xs font-semibold leading-[22px] text-brass-700">{count}</span>}
          </h2>
          {count === 0 ? (
            <p className="border-t border-slate-100 px-5 py-5 text-sm text-slate-600">
              Rien à traiter : pas de question restée sans réponse cette semaine, ni d’action en retard.
            </p>
          ) : (
            <ul>
              {todo.map((item, i) => (
                <li key={item.key} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-slate-100 px-5 py-3.5">
                  <span
                    aria-hidden
                    className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${item.tone === 'danger' ? 'bg-danger-50 text-danger-600' : 'bg-brass-50 text-brass-700'}`}
                  >
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round">
                      {TODO_ICONS[item.tone]}
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1 text-sm">
                    <strong className="block font-semibold text-slate-900">{item.strong}</strong>
                    <span className="text-slate-600">{item.rest?.replace(/^[,:]\s*/, '')}</span>
                  </span>
                  <ButtonLink href={item.href} variant={i === 0 ? 'primary' : 'secondary'} size="sm">
                    {item.action}
                  </ButtonLink>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="week-title" className="rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-4 px-5 pb-3 pt-4">
              <h2 id="week-title" className="font-display text-lg font-bold text-slate-900">
                Cette semaine
              </h2>
              <Link href="/dashboard/tasks" className="text-sm font-semibold text-brand-700 hover:text-brand-800">
                Toutes
              </Link>
            </div>
            {weekTasks.length === 0 ? (
              <p className="border-t border-slate-100 px-5 py-4 text-sm text-slate-600">
                Rien de prévu.{' '}
                <Link href="/dashboard/tasks" className="font-medium text-brand-700 hover:text-brand-800">
                  Ajouter une action
                </Link>
              </p>
            ) : (
              <ul>
                {weekTasks.slice(0, 5).map((t) => {
                  const late = overdue.includes(t);
                  return (
                    <li key={t.id} className="flex gap-3 border-t border-slate-100 px-5 py-3">
                      <span aria-hidden className={`mt-0.5 h-5 w-5 flex-shrink-0 rounded-lg border-2 ${late ? 'border-brass-500' : 'border-slate-400'}`} />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block text-slate-900">{t.title}</span>
                        {t.due_date && (
                          <span className={`text-xs ${late ? 'font-semibold text-brass-700' : 'text-slate-500'}`}>
                            {late ? 'En retard · ' : ''}
                            {formatDue(t.due_date, t.due_time)}
                            {t.priority === 'high' ? ' · prioritaire' : ''}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {weekTasks.length > 5 && (
              <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-600">
                et {plural(weekTasks.length - 5, 'autre action', 'autres actions')}
              </p>
            )}
          </section>

          <UsageGauge
            plan={org.plan}
            credits={usage.credits}
            transcriptionMinutes={usage.transcriptionMinutes}
            overageMode={overageMode}
            overageChargedCents={overageChargedCents}
            compact
          />
        </div>
      </div>

      <section aria-labelledby="corpus-title" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="corpus-title" className="font-display text-lg font-bold text-slate-900">
            Vos corpus
          </h2>
          <Link href="/dashboard/chatbots" className="text-sm font-semibold text-brand-700 hover:text-brand-800">
            {chatbots.length > CORPUS_SHOWN ? `Voir les ${chatbots.length} corpus` : 'Tous les corpus'}
          </Link>
        </div>
        {chatbots.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6">
            <p className="font-display text-lg font-bold text-slate-900">Votre premier corpus</p>
            <p className="mt-1 max-w-xl text-sm text-slate-600">
              Il répond à partir de vos documents, de votre catalogue ou des pages de votre site. Créez-le avec « Nouveau corpus ».
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((bot, i) => {
              const kind = corpusKind(bot.use_case);
              const st = stats[i];
              const base = `/dashboard/chatbots/${bot.id}`;
              const type = corpusTypeOf(bot);
              return (
                <article key={bot.id} className="flex flex-col gap-3.5 rounded-2xl border border-slate-200 bg-white p-[18px]">
                  <div className="flex items-center gap-3">
                    <CorpusTypeBadge type={type} />
                    <span className="min-w-0 flex-1">
                      <Link href={base} className="block truncate font-display text-base font-bold text-slate-900 hover:text-brand-700">
                        {bot.name}
                      </Link>
                      <span className="text-xs text-slate-500">{CORPUS_TYPE_LABELS[type]}</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    {kind === 'site' ? (
                      bot.is_public ? (
                        <span className="inline-flex items-center gap-2 font-semibold text-success-700">
                          <span aria-hidden className="relative flex h-2 w-2">
                            <span className="absolute inset-0 rounded-full bg-success-500 opacity-60 motion-safe:animate-ping" />
                            <span className="relative h-2 w-2 rounded-full bg-success-500" />
                          </span>
                          En ligne
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-500">
                          <span aria-hidden className="h-2 w-2 rounded-full border-2 border-slate-400" />
                          Pas encore sur votre site
                        </span>
                      )
                    ) : (
                      <span className="font-semibold text-slate-500">{kind === 'analyse' ? 'Analyse de documents' : 'Réservé à l’équipe'}</span>
                    )}
                    {st && (
                      <span className="text-slate-500">
                        <strong className="font-display text-slate-900">{fr(st.questions)}</strong> questions ·{' '}
                        <strong className={`font-display ${st.unansweredQuestions > 0 ? 'text-brass-700' : 'text-slate-900'}`}>
                          {fr(st.unansweredQuestions)}
                        </strong>{' '}
                        sans réponse
                      </span>
                    )}
                  </div>
                  <div className="mt-auto flex gap-2">
                    {kind === 'site' && !bot.is_public ? (
                      <ButtonLink href={`${base}?tab=widget`} size="sm" className="flex-1">
                        Installer sur le site
                      </ButtonLink>
                    ) : (
                      <ButtonLink href={`${base}?tab=utiliser`} variant="secondary" size="sm" className="flex-1">
                        {kind === 'analyse' ? 'Analyser' : kind === 'equipe' ? 'Poser une question' : 'Tester'}
                      </ButtonLink>
                    )}
                    <ButtonLink href={base} variant="ghost" size="sm" className="flex-1">
                      Ouvrir
                    </ButtonLink>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {showOnboarding && <OnboardingTour organizationId={org.id} />}
    </div>
  );
}
