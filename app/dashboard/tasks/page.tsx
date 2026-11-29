import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { Card } from '@/components/ui/Card';
import TaskRow, { type TaskRowData } from '@/components/TaskRow';
import TaskComposer from '@/components/TaskComposer';
import { logQueryError } from '@/lib/supabaseResult';
import { isTaskOverdue, normalizeTime, todayInParis } from '@/lib/taskDates';

// Ordre d'affichage : échéance (date puis heure, sans heure en fin de
// journée), priorité haute d'abord à échéance égale.
function compareTasks(a: TaskRowData, b: TaskRowData): number {
  const dueA = a.dueDate ? `${a.dueDate} ${a.dueTime ?? '99:99'}` : '9999';
  const dueB = b.dueDate ? `${b.dueDate} ${b.dueTime ?? '99:99'}` : '9999';
  if (dueA !== dueB) return dueA < dueB ? -1 : 1;
  if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1;
  return 0;
}

function TaskGroup({ title, tone, tasks }: { title: string; tone?: 'red'; tasks: TaskRowData[] }) {
  if (tasks.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className={`text-sm font-semibold ${tone === 'red' ? 'text-red-700' : 'text-slate-700'}`}>
        {title} <span className="font-normal text-slate-400">({tasks.length})</span>
      </h2>
      <Card className="divide-y divide-slate-100">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} />
        ))}
      </Card>
    </section>
  );
}

export default async function TasksPage() {
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: tasksData, error: tasksError } = await supabase
    .from('tasks')
    .select('id, title, description, due_date, due_time, priority, remind_before_minutes, status, chatbots(name)')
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
    };
  });

  const today = todayInParis();
  const pending = tasks.filter((t) => t.status === 'pending').sort(compareTasks);
  const overdue = pending.filter((t) => isTaskOverdue(t.dueDate, t.dueTime));
  const dueToday = pending.filter((t) => t.dueDate === today && !overdue.includes(t));
  const upcoming = pending.filter((t) => t.dueDate !== null && t.dueDate > today);
  const undated = pending.filter((t) => t.dueDate === null);
  const done = tasks.filter((t) => t.status === 'done');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Tâches</h1>
        <p className="mt-1 text-sm text-slate-500">
          Notez ce que vous avez à faire, à l&apos;écrit ou à la voix. Donnez une échéance et recevez un rappel
          par email{user?.email ? ` à ${user.email}` : ''}.
        </p>
      </div>

      <TaskComposer />

      {pending.length === 0 ? (
        <Card className="px-5 py-12 text-center text-sm text-slate-500">
          <p className="font-medium text-slate-700">Rien à faire pour l&apos;instant.</p>
          <p className="mt-1">
            Ajoutez une tâche ci-dessus. Les actions décidées dans les réunions enregistrées sur vos assistants
            internes apparaissent aussi ici automatiquement.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          <TaskGroup title="En retard" tone="red" tasks={overdue} />
          <TaskGroup title="Aujourd'hui" tasks={dueToday} />
          <TaskGroup title="À venir" tasks={upcoming} />
          <TaskGroup title="Sans échéance" tasks={undated} />
        </div>
      )}

      {done.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-sm font-medium text-slate-500 hover:text-slate-700">
            {done.length} tâche{done.length > 1 ? 's' : ''} terminée{done.length > 1 ? 's' : ''}
          </summary>
          <Card className="mt-3 divide-y divide-slate-100">
            {done.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </Card>
        </details>
      )}
    </div>
  );
}
