import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg, getSessionUser } from '@/lib/org';
import TaskRow, { type TaskRowData } from '@/components/TaskRow';
import TaskComposer from '@/components/TaskComposer';
import TasksToDocumentButton from '@/components/TasksToDocumentButton';
import ClearDoneTasksButton from '@/components/ClearDoneTasksButton';
import { logQueryError } from '@/lib/supabaseResult';
import { isTaskOverdue, normalizeTime, todayInParis } from '@/lib/tasks/taskDates';
import { listConnections } from '@/lib/connectors/connections';
import { CONNECTORS_ALLOWED_PLANS } from '@/lib/billing/plans';
import { Eyebrow } from '@/components/ui/Page';

// Ordre d'affichage : échéance (date puis heure, sans heure en fin de
// journée), priorité haute d'abord à échéance égale.
function compareTasks(a: TaskRowData, b: TaskRowData): number {
  const dueA = a.dueDate ? `${a.dueDate} ${a.dueTime ?? '99:99'}` : '9999';
  const dueB = b.dueDate ? `${b.dueDate} ${b.dueTime ?? '99:99'}` : '9999';
  if (dueA !== dueB) return dueA < dueB ? -1 : 1;
  if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1;
  return 0;
}

function TaskGroup({
  title,
  tone,
  tasks,
  calendarLabel,
}: {
  title: string;
  tone?: 'danger';
  tasks: TaskRowData[];
  calendarLabel: string | null;
}) {
  if (tasks.length === 0) return null;
  return (
    <section aria-label={title} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <h2
        className={`flex items-center gap-2 border-b border-slate-100 px-5 py-3 font-mono text-xs font-medium uppercase tracking-[0.1em] ${
          tone === 'danger' ? 'text-danger-700' : 'text-brand-700'
        }`}
      >
        {title}
        <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600">
          {tasks.length}
        </span>
      </h2>
      <ul className="divide-y divide-slate-100">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} calendarLabel={calendarLabel} />
        ))}
      </ul>
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'danger' | 'accent' }) {
  const color = tone === 'danger' && value > 0 ? 'text-danger-700' : tone === 'accent' && value > 0 ? 'text-brand-700' : 'text-slate-900';
  return (
    <div className="min-w-[6.5rem] rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <p className={`text-2xl font-semibold tabular-nums ${color}`}>{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}

export default async function TasksPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ vue?: string }> }) {
  const searchParams = await searchParamsPromise;
  const org = await getCurrentOrg();
  if (!org) notFound();

  const showDone = searchParams.vue === 'terminees';
  const supabase = await createClient();
  const user = await getSessionUser();

  const { data: tasksData, error: tasksError } = await supabase
    .from('tasks')
    .select('id, title, description, due_date, due_time, priority, remind_before_minutes, status, calendar_event_id, calendar_event_url, chatbots(name)')
    .eq('organization_id', org.id)
    .order('created_at', { ascending: false });
  const rows = logQueryError('tasks_page.tasks_failed', { orgId: org.id }, tasksData, tasksError) ?? [];

  const tasks: TaskRowData[] = rows.map((t) => {
    const chatbot = Array.isArray(t.chatbots) ? t.chatbots[0] : t.chatbots;
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      dueDate: t.due_date,
      dueTime: normalizeTime(t.due_time),
      priority: t.priority,
      remindBeforeMinutes: t.remind_before_minutes,
      status: t.status,
      sourceName: chatbot?.name ?? null,
      inCalendar: !!t.calendar_event_id,
      calendarEventUrl: t.calendar_event_url,
    };
  });

  // Agenda où ajouter une action datée : le premier compte qui autorise la création de rendez-vous.
  const writableCalendar = CONNECTORS_ALLOWED_PLANS.includes(org.plan)
    ? (await listConnections(supabase, org.id)).find(
        (c) => (c.provider === 'google' || c.provider === 'microsoft') && c.permissions.includes('calendar_write')
      )
    : undefined;
  const calendarLabel = writableCalendar
    ? writableCalendar.provider === 'google'
      ? 'Google Agenda'
      : 'l’agenda Outlook'
    : null;

  const today = todayInParis();
  const pending = tasks.filter((t) => t.status === 'pending').sort(compareTasks);
  const overdue = pending.filter((t) => isTaskOverdue(t.dueDate, t.dueTime));
  const dueToday = pending.filter((t) => t.dueDate === today && !overdue.includes(t));
  const upcoming = pending.filter((t) => t.dueDate !== null && t.dueDate > today);
  const undated = pending.filter((t) => t.dueDate === null);
  const done = tasks.filter((t) => t.status === 'done');

  const views = [
    { href: '/dashboard/tasks', label: 'À faire', count: pending.length, active: !showDone },
    { href: '/dashboard/tasks?vue=terminees', label: 'Terminées', count: done.length, active: showDone },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-xl">
          <Eyebrow>Suivi</Eyebrow>
          <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.1] tracking-[-0.035em] text-slate-900 sm:text-[2.5rem]">Actions</h1>
          <p className="mt-1 text-sm text-slate-500">
            Rendez-vous à planifier, relances, livrables : notez ce qui doit être fait, à l&apos;écrit ou à la voix. Les échéances déclenchent un rappel
            par email{user?.email ? <> à <span className="font-medium text-slate-700">{user.email}</span></> : ''}.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Stat label="En retard" value={overdue.length} tone="danger" />
          <Stat label="Aujourd'hui" value={dueToday.length} tone="accent" />
          <Stat label="À venir" value={upcoming.length} />
        </div>
      </div>

      <TaskComposer />
      {pending.length > 0 && <TasksToDocumentButton />}

      <div className="space-y-4">
        <nav aria-label="Affichage des actions" className="flex gap-1 border-b border-slate-200">
          {views.map((v) => (
            <Link
              key={v.href}
              href={v.href}
              aria-current={v.active ? 'page' : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                v.active
                  ? 'border-slate-900 font-semibold text-slate-900'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
              }`}
            >
              {v.label}
              <span className="ml-1.5 text-slate-500">{v.count}</span>
            </Link>
          ))}
        </nav>

        {showDone ? (
          done.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-5 py-10 text-center text-sm text-slate-500">
              Aucune action terminée pour l&apos;instant.
            </p>
          ) : (
            <div className="space-y-3">
              <ClearDoneTasksButton count={done.length} />
              <TaskGroup title="Terminées" tasks={done} calendarLabel={null} />
            </div>
          )
        ) : pending.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
            <p className="font-medium text-slate-800">Rien en attente</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
              Décrivez une action dans le champ ci-dessus, ou dictez-en plusieurs à la suite. Les actions décidées
              dans vos enregistrements vocaux arrivent aussi ici.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <TaskGroup title="En retard" tone="danger" tasks={overdue} calendarLabel={calendarLabel} />
            <TaskGroup title="Aujourd'hui" tasks={dueToday} calendarLabel={calendarLabel} />
            <TaskGroup title="À venir" tasks={upcoming} calendarLabel={calendarLabel} />
            <TaskGroup title="Sans échéance" tasks={undated} calendarLabel={calendarLabel} />
          </div>
        )}
      </div>
    </div>
  );
}
