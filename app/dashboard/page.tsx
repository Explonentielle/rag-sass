import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg, getSessionUser } from '@/lib/org';
import CreateOrgForm from '@/components/CreateOrgForm';
import CreateCorpusDialog from '@/components/CreateCorpusDialog';
import OnboardingTour from '@/components/OnboardingTour';
import UsageGauge from '@/components/UsageGauge';
import HomeView, { type HomeTodo } from '@/components/dashboard/HomeView';
import { corpusKind } from '@/lib/ai/corpusModels';
import { isToContact, toLeadItem } from '@/lib/agent/leadItems';
import { listRecentLeads } from '@/lib/agent/leadRecords';
import { mergeUnanswered } from '@/lib/dashboard/homeFeed';
import { toCorpusCard } from '@/lib/dashboard/corpusCards';
import { downvotedLink, unansweredLink } from '@/lib/dashboard/corpusOverview';
import { loadOpenQuestions } from '@/lib/dashboard/openQuestions';
import { loadCoverUrls } from '@/lib/dashboard/corpusCoverStore';
import { loadChatbotStats, type ChatbotStats } from '@/lib/chat/chatbotStats';
import { getMonthlyUsage, startOfCurrentMonthDate } from '@/lib/billing/usage';
import { addDays, formatDue, isTaskOverdue, normalizeTime, todayInParis } from '@/lib/tasks/taskDates';
import { logQueryError } from '@/lib/supabaseResult';
import { createPendingOrg } from '@/lib/auth/pendingOrg';

// Fenêtre courte : l'accueil montre ce qui demande une action maintenant.
const ATTENTION_DAYS = 7;
// Corpus dont les chiffres sont lus à chaque ouverture ; au-delà, la page Corpus.
const CORPUS_READ = 9;
const LIST_SHOWN = 5;
// Prospects lus pour compter ceux qu'on peut contacter (coordonnées chiffrées : rien à compter en base).
const LEADS_READ = 200;

function plural(n: number, word: string, pluralWord = `${word}s`) {
  return `${n.toLocaleString('fr-FR')} ${n > 1 ? pluralWord : word}`;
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
  const shown = chatbots.slice(0, CORPUS_READ);
  // Mêmes chiffres que l'onglet Statistiques (sur 7 jours) ; un échec, déjà
  // journalisé par le chargeur, laisse simplement la carte sans chiffres.
  const since = new Date(Date.now() - ATTENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const [stats, recentLeads, covers] = await Promise.all([
    Promise.all(
      shown.map((bot): Promise<ChatbotStats | null> =>
        loadChatbotStats(supabase, bot.id, { visitorsOnly: bot.is_public, days: ATTENTION_DAYS }).catch(() => null)
      )
    ),
    listRecentLeads(supabase, chatbots.map((bot) => bot.id), since, LEADS_READ).catch(() => null),
    loadCoverUrls(supabase, shown.map((bot) => bot.id)),
  ]);

  const open = await loadOpenQuestions(supabase, shown.map((bot, i) => ({ id: bot.id, stats: stats[i] })));

  const weekTasks = (tasksResult.data ?? []).map((t) => ({ ...t, due_time: normalizeTime(t.due_time) }));
  const overdue = weekTasks.filter((t) => isTaskOverdue(t.due_date, t.due_time));
  const overageChargedCents = (overageResult.data ?? []).reduce((sum, c) => sum + c.amount_cents, 0);
  const overageMode = billingResult.data?.overage_mode ?? 'block';
  const documentErrors = errorResult.count ?? 0;

  // Uniquement pour une toute nouvelle organisation, une fois par utilisateur.
  const showOnboarding = chatbots.length === 0 && !user?.user_metadata?.onboarding_dismissed;
  const hello = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' });

  const todo: HomeTodo[] = [];
  shown.forEach((bot, i) => {
    const unanswered = open[i]?.total ?? 0;
    if (unanswered > 0) {
      const link = unansweredLink({ id: bot.id, kind: corpusKind(bot.use_case), isPublic: bot.is_public });
      todo.push({
        key: `unanswered-${bot.id}`,
        href: link.href,
        title: plural(unanswered, 'question sans réponse', 'questions sans réponse'),
        detail: bot.name,
        action: link.canAnswer ? 'Y répondre' : 'Les voir',
        tone: 'brass',
      });
    }
  });
  if (overdue.length > 0) {
    todo.push({
      key: 'overdue',
      href: '/dashboard/tasks',
      title: plural(overdue.length, 'action en retard', 'actions en retard'),
      detail: overdue.length === 1 ? overdue[0].title : `Dont « ${overdue[0].title} »`,
      action: 'Ouvrir',
      tone: 'brass',
    });
  }
  if (documentErrors > 0) {
    todo.push({
      key: 'errors',
      href: '/dashboard/documents?etat=illisibles',
      title: plural(documentErrors, 'document illisible', 'documents illisibles'),
      detail: 'Vos corpus ne peuvent pas s’en servir',
      action: 'Voir',
      tone: 'danger',
    });
  }

  const sum = (pick: (st: ChatbotStats) => number) => stats.reduce((total, st) => total + (st ? pick(st) : 0), 0);
  const leadItems = recentLeads?.leads.map((l) => toLeadItem(l, l.chatbotId)) ?? null;
  const names = new Map(chatbots.map((bot) => [bot.id, bot.name]));
  // Jours du premier corpus lisible : tous les chargements portent sur la même fenêtre.
  const days = stats.find((st) => st !== null)?.daily.map((d) => d.date) ?? [];

  return (
    <>
      <HomeView
        date={hello}
        orgName={org.name}
        online={chatbots.filter((bot) => corpusKind(bot.use_case) === 'site' && bot.is_public).length}
        week={
          days.length > 0
            ? {
                questions: sum((st) => st.questions),
                conversations: sum((st) => st.conversations),
                unanswered: sum((st) => st.unansweredQuestions),
                thumbsUp: sum((st) => st.thumbsUp),
                thumbsDown: sum((st) => st.thumbsDown),
                downvoted: shown
                  .map((bot, i) => ({ id: bot.id, name: bot.name, count: stats[i]?.thumbsDown ?? 0, href: downvotedLink({ id: bot.id, kind: corpusKind(bot.use_case) }) }))
                  .filter((c) => c.count > 0)
                  .sort((a, b) => b.count - a.count),
                leads: leadItems && { toContact: leadItems.filter((l) => isToContact(l) && Date.parse(l.createdAt) >= Date.parse(since)).length, total: recentLeads!.countSince },
                daily: days.map((date, i) => ({ date, questions: sum((st) => st.daily[i]?.questions ?? 0) })),
              }
            : null
        }
        todo={todo}
        tasks={weekTasks.map((t) => ({
          id: t.id,
          title: t.title,
          due: t.due_date ? formatDue(t.due_date, t.due_time) : null,
          late: overdue.includes(t),
          priority: t.priority === 'high',
        }))}
        questions={mergeUnanswered(shown.map((bot, i) => ({ id: bot.id, name: bot.name, unanswered: open[i]?.list ?? [] })), LIST_SHOWN)}
        leads={leadItems?.filter(isToContact).slice(0, LIST_SHOWN).map((l) => ({ ...l, corpusName: names.get(l.chatbotId) ?? '' })) ?? null}
        corpora={shown.map((bot, i) => toCorpusCard(bot, stats[i], covers))}
        corpusTotal={chatbots.length}
        createAction={<CreateCorpusDialog organizationId={org.id} plan={org.plan} customTemplates={templatesResult.data ?? []} />}
        gauge={
          <UsageGauge
            plan={org.plan}
            credits={usage.credits}
            transcriptionMinutes={usage.transcriptionMinutes}
            overageMode={overageMode}
            overageChargedCents={overageChargedCents}
            compact
          />
        }
      />
      {showOnboarding && <OnboardingTour organizationId={org.id} />}
    </>
  );
}
