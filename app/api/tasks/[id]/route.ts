import { NextResponse } from 'next/server';
import { reportDbError } from '@/lib/reportError';
import { createClient } from '@/lib/supabase/server';
import { logInfo } from '@/lib/logger';
import { parseTaskPatch } from '@/lib/tasks/taskInput';
import { normalizeTime, reminderInstant } from '@/lib/tasks/taskDates';
import type { Database } from '@/types/database';

type TaskUpdate = Database['public']['Tables']['tasks']['Update'];

// Modifie une tâche : statut, titre, description, échéance, priorité ou rappel.
export async function PATCH(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const parsed = parseTaskPatch(await request.json().catch(() => null));
  if ('error' in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const { patch } = parsed;

  // RLS (tasks_select : scopée par organisation) impose le tenant : un id
  // d'une autre organisation ne sera simplement pas trouvé.
  const { data: current, error: readError } = await supabase
    .from('tasks')
    .select('due_date, due_time, remind_before_minutes')
    .eq('id', params.id)
    .maybeSingle();
  if (readError) {
    const { message } = reportDbError('task.read_failed', readError, { taskId: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (!current) {
    return NextResponse.json({ error: 'Action introuvable.' }, { status: 404 });
  }

  const update: TaskUpdate = {};
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.description !== undefined) update.description = patch.description;
  if (patch.priority !== undefined) update.priority = patch.priority;

  const scheduleChanged =
    patch.dueDate !== undefined || patch.dueTime !== undefined || patch.remindBeforeMinutes !== undefined;
  if (scheduleChanged) {
    const dueDate = patch.dueDate !== undefined ? patch.dueDate : current.due_date;
    const dueTime = patch.dueTime !== undefined ? patch.dueTime : normalizeTime(current.due_time);
    const remind =
      patch.remindBeforeMinutes !== undefined ? patch.remindBeforeMinutes : current.remind_before_minutes;

    if (!dueDate && (dueTime || remind !== null)) {
      return NextResponse.json(
        { error: 'Choisissez une date avant une heure ou un rappel.' },
        { status: 400 }
      );
    }

    update.due_date = dueDate;
    update.due_time = dueTime;
    update.remind_before_minutes = remind;
    // Nouvelle échéance : le rappel repart de zéro, sauf si son moment est
    // déjà passé (on ne rappelle pas après coup).
    const remindAt = reminderInstant(dueDate, dueTime, remind);
    const now = new Date();
    update.reminder_sent_at = remindAt && remindAt.getTime() <= now.getTime() ? now.toISOString() : null;
    update.overdue_notified_on = null;
  }

  const { error } = await supabase.from('tasks').update(update).eq('id', params.id);
  if (error) {
    const { message } = reportDbError('task.update_failed', error, { taskId: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const { error } = await supabase.from('tasks').delete().eq('id', params.id);
  if (error) {
    const { message } = reportDbError('task.delete_failed', error, { taskId: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  logInfo('task.deleted', { taskId: params.id });
  return NextResponse.json({ ok: true });
}
