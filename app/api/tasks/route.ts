import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { reportDbError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';
import { normalizeTaskInputs, TASK_BATCH_MAX } from '@/lib/tasks/taskInput';
import { reminderInstant } from '@/lib/tasks/taskDates';

// Crée une ou plusieurs tâches dans l'organisation active, au nom de
// l'utilisateur connecté (qui recevra leurs rappels).
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const org = await getCurrentOrg();
  if (!org) {
    return NextResponse.json({ error: 'Aucune organisation active.' }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const tasks = normalizeTaskInputs(body?.tasks);
  if (tasks.length === 0) {
    return NextResponse.json({ error: 'Donnez au moins un intitulé d’action.' }, { status: 400 });
  }
  if (Array.isArray(body?.tasks) && body.tasks.length > TASK_BATCH_MAX) {
    return NextResponse.json(
      { error: `${TASK_BATCH_MAX} actions au maximum en une fois.` },
      { status: 400 }
    );
  }

  const now = Date.now();
  const { data, error } = await supabase
    .from('tasks')
    .insert(
      tasks.map((t) => {
        const remindAt = reminderInstant(t.dueDate, t.dueTime, t.remindBeforeMinutes);
        return {
          organization_id: org.id,
          created_by: user.id,
          chatbot_id: t.chatbotId,
          title: t.title,
          description: t.description,
          due_date: t.dueDate,
          due_time: t.dueTime,
          priority: t.priority,
          remind_before_minutes: t.remindBeforeMinutes,
          // Moment du rappel déjà passé à la création : on ne l'envoie pas.
          reminder_sent_at: remindAt && remindAt.getTime() <= now ? new Date(now).toISOString() : null,
        };
      })
    )
    .select('id');

  if (error) {
    const { message } = reportDbError('task.create_failed', error, { orgId: org.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  logInfo('task.created', { orgId: org.id, count: data?.length ?? 0 });
  return NextResponse.json({ ids: (data ?? []).map((t) => t.id) });
}
