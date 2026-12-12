import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg, getSessionUser } from '@/lib/org';
import CreateOrgForm from '@/components/CreateOrgForm';
import CreateCorpusDialog from '@/components/CreateCorpusDialog';
import OnboardingTour from '@/components/OnboardingTour';
import UsageGauge from '@/components/UsageGauge';
import { ButtonLink } from '@/components/ui/Button';
import { Badge, Card } from '@/components/ui/Card';
import { IconBadge, ICONS } from '@/components/icons';
import { CORPUS_TYPE_LABELS, corpusKind, corpusTypeOf, type CorpusKind } from '@/lib/ai/corpusModels';
import { loadChatbotStats, type ChatbotStats } from '@/lib/chat/chatbotStats';
import { getMonthlyUsage, startOfCurrentMonthDate } from '@/lib/billing/usage';
import { addDays, formatDue, isTaskOverdue, normalizeTime, todayInParis } from '@/lib/tasks/taskDates';
import { logQueryError } from '@/lib/supabaseResult';

const KIND_ICONS: Record<CorpusKind, React.ReactNode> = {
  site: ICONS.globe,
  equipe: ICONS.index,
  analyse: ICONS.layers,
};

// Fenêtre courte : l'accueil montre ce qui demande une action maintenant.
const ATTENTION_DAYS = 7;
const CORPUS_SHOWN = 4;

function plural(n: number, word: string, pluralWord = `${word}s`) {
  return `${n.toLocaleString('fr-FR')} ${n > 1 ? pluralWord : word}`;
}

function Section({
  title,
  href,
  linkLabel,
  children,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
        {href && (
          <Link href={href} className="text-sm font-medium text-brand-700 hover:text-brand-800">
            {linkLabel ?? 'Voir tout'}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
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

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-slate-600">
            <span className="capitalize">{hello}</span> · {org.name}
          </p>
          <h1 className="mt-1 text-[28px] font-bold leading-9 text-slate-900">Ce qui vous attend</h1>
        </div>
        <CreateCorpusDialog organizationId={org.id} plan={org.plan} customTemplates={templatesResult.data ?? []} />
      </div>

      <Section title="À traiter">
        {todo.length === 0 ? (
          <Card className="px-5 py-4 text-sm text-slate-600">
            Rien à traiter pour l’instant : pas de question restée sans réponse cette semaine, ni d’action en retard.
          </Card>
        ) : (
          <ul className="overflow-hidden rounded-xl border border-brass-200 bg-brass-50">
            {todo.map((item) => (
              <li key={item.key} className="border-b border-brass-100 last:border-b-0">
                <Link href={item.href} className="flex min-h-[52px] items-center gap-3 px-4 py-3 text-slate-900 hover:bg-brass-100/60">
                  {item.tone === 'danger' ? (
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] flex-shrink-0 text-danger-600" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden>
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v6M12 16.5v.5" />
                    </svg>
                  ) : (
                    <span aria-hidden className="h-2 w-2 flex-shrink-0 rounded-full bg-brass-500" />
                  )}
                  <span className="min-w-0 flex-1 text-sm">
                    <strong className="font-semibold">{item.strong}</strong> {item.rest}
                  </span>
                  <span className="flex-shrink-0 text-sm font-semibold text-brass-700">{item.action}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Section title="Vos corpus" href="/dashboard/chatbots" linkLabel="Tous les corpus">
            {chatbots.length === 0 ? (
              <Card className="flex flex-col items-start gap-3 border-dashed border-slate-300 p-6">
                <p className="text-lg font-semibold text-slate-900">
                  Votre premier <span className="font-[family-name:var(--font-display)] font-normal italic">corpus</span>
                </p>
                <p className="text-sm text-slate-600">
                  Un corpus est un assistant qui répond à partir de vos documents, de votre catalogue ou des pages de votre site.
                </p>
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {shown.map((bot, i) => {
                  const kind = corpusKind(bot.use_case);
                  const s = stats[i];
                  const base = `/dashboard/chatbots/${bot.id}`;
                  return (
                    <Card key={bot.id} className={`flex flex-col gap-4 p-5 ${i === 0 && shown.length % 2 === 1 ? 'sm:col-span-2' : ''}`}>
                      <div className="flex items-start gap-3">
                        <IconBadge size="md" spacing="">
                          {KIND_ICONS[kind]}
                        </IconBadge>
                        <div className="min-w-0 flex-1">
                          <Link href={base} className="block truncate text-lg font-semibold text-slate-900 hover:text-brand-700">
                            {bot.name}
                          </Link>
                          <p className="text-xs text-slate-600">{CORPUS_TYPE_LABELS[corpusTypeOf(bot)]}</p>
                        </div>
                        {kind === 'site' ? (
                          <Badge tone={bot.is_public ? 'green' : 'neutral'} dot>
                            {bot.is_public ? 'Widget publié' : 'Non publié'}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Équipe</Badge>
                        )}
                      </div>
                      {s && (
                        <dl className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-3">
                          <div className="flex flex-col-reverse">
                            <dt className="text-xs text-slate-600">questions, 7 jours</dt>
                            <dd className="text-2xl font-bold tabular-nums text-slate-900">{s.questions.toLocaleString('fr-FR')}</dd>
                          </div>
                          <div className="flex flex-col-reverse">
                            <dt className="text-xs text-slate-600">sans réponse</dt>
                            <dd className={`text-2xl font-bold tabular-nums ${s.unansweredQuestions > 0 ? 'text-brass-700' : 'text-slate-900'}`}>
                              {s.unansweredQuestions.toLocaleString('fr-FR')}
                            </dd>
                          </div>
                          <div className="flex flex-col-reverse">
                            <dt className="text-xs text-slate-600">avis négatifs</dt>
                            <dd className="text-2xl font-bold tabular-nums text-slate-900">{s.thumbsDown.toLocaleString('fr-FR')}</dd>
                          </div>
                        </dl>
                      )}
                      <div className="mt-auto flex flex-wrap gap-2">
                        <ButtonLink href={`${base}?tab=utiliser`} variant="secondary">
                          {kind === 'analyse' ? 'Analyser' : kind === 'equipe' ? 'Interroger' : 'Tester'}
                        </ButtonLink>
                        {kind !== 'analyse' && (
                          <ButtonLink href={`${base}?tab=connaissances`} variant="ghost">
                            Ajouter des connaissances
                          </ButtonLink>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </Section>
        </div>

        <div className="flex flex-col gap-8">
          <Section title="Cette semaine" href="/dashboard/tasks" linkLabel="Actions">
            <Card>
              {weekTasks.length === 0 ? (
                <p className="px-5 py-4 text-sm text-slate-600">
                  Rien de prévu cette semaine.{' '}
                  <Link href="/dashboard/tasks" className="font-medium text-brand-700 hover:text-brand-800">
                    Ajouter une action
                  </Link>
                </p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {weekTasks.slice(0, 6).map((t) => {
                    const late = overdue.includes(t);
                    return (
                      <li key={t.id} className="flex gap-3 px-4 py-3">
                        <span
                          aria-hidden
                          className={`mt-0.5 h-5 w-5 flex-shrink-0 rounded-full border-[1.5px] ${late ? 'border-brass-500' : 'border-slate-500'}`}
                        />
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="block truncate text-slate-900">
                            {t.title}
                            {t.priority === 'high' && <span className="ml-1 text-xs font-semibold text-brass-700">· prioritaire</span>}
                          </span>
                          {t.due_date && (
                            <span className={`text-xs ${late ? 'font-semibold text-brass-700' : 'text-slate-600'}`}>
                              {late ? 'En retard · ' : ''}
                              {formatDue(t.due_date, t.due_time)}
                            </span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {weekTasks.length > 6 && (
                <p className="border-t border-slate-200 px-4 py-2 text-xs text-slate-600">
                  et {plural(weekTasks.length - 6, 'autre action', 'autres actions')}
                </p>
              )}
            </Card>
          </Section>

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

      {showOnboarding && <OnboardingTour organizationId={org.id} />}
    </div>
  );
}
