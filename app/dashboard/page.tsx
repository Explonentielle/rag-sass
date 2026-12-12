import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg, getSessionUser } from '@/lib/org';
import CreateOrgForm from '@/components/CreateOrgForm';
import CreateCorpusDialog from '@/components/CreateCorpusDialog';
import OnboardingTour from '@/components/OnboardingTour';
import UsageGauge from '@/components/UsageGauge';
import { Badge } from '@/components/ui/Card';
import { Eyebrow, PageHeader, Stat } from '@/components/ui/Registre';
import { CORPUS_TYPE_LABELS, corpusKind, corpusTypeOf } from '@/lib/ai/corpusModels';
import { loadChatbotStats, type ChatbotStats } from '@/lib/chat/chatbotStats';
import { getMonthlyUsage, startOfCurrentMonthDate } from '@/lib/billing/usage';
import { addDays, formatDue, isTaskOverdue, normalizeTime, todayInParis } from '@/lib/tasks/taskDates';
import { logQueryError } from '@/lib/supabaseResult';

// Fenêtre courte : l'accueil montre ce qui demande une action maintenant.
const ATTENTION_DAYS = 7;
const CORPUS_SHOWN = 4;

const NUMBER_WORDS = ['Aucune', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf'];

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
  if (!org) return <CreateOrgForm />;

  const supabase = await createClient();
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
      rest: ': l’assistant ne peut pas s’en servir',
      action: 'Voir',
      tone: 'danger',
    });
  }

  const sum = (pick: (st: ChatbotStats) => number) => stats.reduce((total, st) => total + (st ? pick(st) : 0), 0);
  const hasStats = stats.some((st) => st !== null);
  const count = todo.length;
  const headline =
    count === 0 ? (
      <>Bonjour. Rien ne vous attend pour l’instant.</>
    ) : (
      <>
        Bonjour.{' '}
        <em className="text-brass-700">
          {count < NUMBER_WORDS.length ? NUMBER_WORDS[count] : fr(count)} chose{count > 1 ? 's' : ''}
        </em>{' '}
        {count > 1 ? 'attendent' : 'attend'} votre réponse.
      </>
    );

  return (
    <div className="space-y-12">
      <PageHeader
        eyebrow={
          <>
            <span className="capitalize">{hello}</span> · {org.name}
          </>
        }
        title={headline}
        actions={<CreateCorpusDialog organizationId={org.id} plan={org.plan} customTemplates={templatesResult.data ?? []} />}
      />

      {hasStats && (
        <dl className="grid grid-cols-2 gap-x-8 gap-y-6 lg:grid-cols-4">
          <Stat value={fr(sum((st) => st.questions))} label="Questions, 7 jours" />
          <Stat value={fr(sum((st) => st.unansweredQuestions))} label="Restées sans réponse" tone={sum((st) => st.unansweredQuestions) > 0 ? 'brass' : 'ink'} />
          <Stat value={fr(sum((st) => st.thumbsDown))} label="Avis négatifs" />
          <Stat value={fr(overdue.length)} label="Actions en retard" tone={overdue.length > 0 ? 'brass' : 'ink'} />
        </dl>
      )}

      <div className="grid gap-x-16 gap-y-12 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-12">
          <section aria-labelledby="todo-title">
            <Eyebrow as="h2" id="todo-title" index={1}>
              À traiter
            </Eyebrow>
            {todo.length === 0 ? (
              <p className="mt-3 border-y border-slate-300 py-5 text-sm text-slate-600">
                Pas de question restée sans réponse cette semaine, ni d’action en retard.
              </p>
            ) : (
              <ol className="mt-3 border-b border-slate-300">
                {todo.map((item, i) => (
                  <li key={item.key} className="border-t border-slate-300">
                    <Link href={item.href} className="group grid grid-cols-[3rem_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1 py-5 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto]">
                      <span className={`font-serif text-3xl leading-none ${item.tone === 'danger' ? 'text-danger-600' : 'text-brass-700'}`}>
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[1.0625rem] leading-7 text-slate-900">
                        <strong className="font-semibold">{item.strong}</strong> {item.rest}
                      </span>
                      <span className="col-start-2 justify-self-start border-b-[1.5px] border-brass-500 text-sm font-semibold text-slate-900 group-hover:border-slate-900 sm:col-start-auto sm:justify-self-end">
                        {item.action}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section aria-labelledby="corpus-title">
            <div className="flex items-baseline justify-between gap-4">
              <Eyebrow as="h2" id="corpus-title" index={2}>
                Vos corpus · 7 derniers jours
              </Eyebrow>
              <Link href="/dashboard/chatbots" className="text-sm font-medium text-brand-700 hover:text-brand-800">
                Tous les corpus
              </Link>
            </div>
            {chatbots.length === 0 ? (
              <div className="mt-3 border-y border-slate-300 py-8">
                <p className="font-serif text-2xl text-slate-900">
                  Votre premier <em>corpus</em>
                </p>
                <p className="mt-2 max-w-xl text-sm text-slate-600">
                  Un corpus est un assistant qui répond à partir de vos documents, de votre catalogue ou des pages de votre site.
                  Créez-le avec « Nouveau corpus ».
                </p>
              </div>
            ) : (
              <table className="mt-3 w-full border-collapse text-left">
                <thead className="sr-only sm:not-sr-only">
                  <tr className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                    <th scope="col" className="pb-2 font-medium">Corpus</th>
                    <th scope="col" className="hidden pb-2 text-right font-medium sm:table-cell">Questions</th>
                    <th scope="col" className="hidden pb-2 text-right font-medium sm:table-cell">Sans réponse</th>
                    <th scope="col" className="pb-2 text-right font-medium">État</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((bot, i) => {
                    const kind = corpusKind(bot.use_case);
                    const st = stats[i];
                    return (
                      <tr key={bot.id} className="border-t border-slate-300 last:border-b">
                        <td className="py-5 pr-4 align-baseline">
                          <Link href={`/dashboard/chatbots/${bot.id}`} className="font-serif text-2xl leading-8 text-slate-900 hover:text-brand-700">
                            {bot.name}
                          </Link>
                          <p className="mt-1 font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                            {CORPUS_TYPE_LABELS[corpusTypeOf(bot)]}
                            <span className="sm:hidden">
                              {st ? ` · ${plural(st.questions, 'question')} · ${fr(st.unansweredQuestions)} sans réponse` : ''}
                            </span>
                          </p>
                        </td>
                        <td className="hidden py-5 text-right align-baseline font-display text-[1.75rem] font-extrabold tabular-nums tracking-[-0.03em] text-slate-900 sm:table-cell">
                          {st ? fr(st.questions) : '–'}
                        </td>
                        <td
                          className={`hidden py-5 pl-6 text-right align-baseline font-display text-[1.75rem] font-extrabold tabular-nums tracking-[-0.03em] sm:table-cell ${st && st.unansweredQuestions > 0 ? 'text-brass-700' : 'text-slate-900'}`}
                        >
                          {st ? fr(st.unansweredQuestions) : '–'}
                        </td>
                        <td className="py-5 pl-6 text-right align-baseline">
                          {kind === 'site' ? (
                            <Badge tone={bot.is_public ? 'green' : 'neutral'} dot live={bot.is_public}>
                              {bot.is_public ? 'En ligne' : 'Non publié'}
                            </Badge>
                          ) : (
                            <Badge tone="neutral">{kind === 'analyse' ? 'Analyse' : 'Équipe'}</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <aside className="space-y-12">
          <section aria-labelledby="week-title">
            <div className="flex items-baseline justify-between gap-4">
              <Eyebrow as="h2" id="week-title" index={3}>
                Cette semaine
              </Eyebrow>
              <Link href="/dashboard/tasks" className="text-sm font-medium text-brand-700 hover:text-brand-800">
                Actions
              </Link>
            </div>
            {weekTasks.length === 0 ? (
              <p className="mt-3 border-y border-slate-300 py-4 text-sm text-slate-600">
                Rien de prévu.{' '}
                <Link href="/dashboard/tasks" className="font-medium text-brand-700 hover:text-brand-800">
                  Ajouter une action
                </Link>
              </p>
            ) : (
              <ul className="mt-3 border-b border-slate-300">
                {weekTasks.slice(0, 6).map((t) => {
                  const late = overdue.includes(t);
                  return (
                    <li key={t.id} className="border-t border-slate-300 py-3.5">
                      {t.due_date && (
                        <p className={`font-mono text-xs uppercase tracking-[0.08em] ${late ? 'text-brass-700' : 'text-slate-500'}`}>
                          {late ? 'En retard · ' : ''}
                          {formatDue(t.due_date, t.due_time)}
                          {t.priority === 'high' ? ' · prioritaire' : ''}
                        </p>
                      )}
                      <p className="mt-1 text-sm text-slate-900">{t.title}</p>
                    </li>
                  );
                })}
              </ul>
            )}
            {weekTasks.length > 6 && (
              <p className="mt-2 text-xs text-slate-600">et {plural(weekTasks.length - 6, 'autre action', 'autres actions')}</p>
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
        </aside>
      </div>

      {showOnboarding && <OnboardingTour organizationId={org.id} />}
    </div>
  );
}
