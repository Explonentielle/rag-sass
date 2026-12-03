import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getCurrentOrg } from '@/lib/org';
import { createCalendarEvent } from '@/lib/calendar/calendars';
import { listConnections } from '@/lib/connectors/connections';
import { CONNECTORS_ALLOWED_PLANS } from '@/lib/billing/plans';
import { normalizeTime, parisLocalToInstant } from '@/lib/tasks/taskDates';
import { reportError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';
import type { CalendarProvider } from '@/types/database';

const TIMED_EVENT_MINUTES = 30;

// Ajoute une action datée à l'agenda connecté (docs/roadmap.md item 83) :
// événement de 30 minutes à l'heure de l'échéance, ou sur la journée entière
// sans heure. Une action n'est ajoutée qu'une fois.
export async function POST(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const org = await getCurrentOrg();
  if (!org) return NextResponse.json({ error: 'Aucune organisation active.' }, { status: 400 });
  if (!CONNECTORS_ALLOWED_PLANS.includes(org.plan)) {
    return NextResponse.json({ error: 'Les connecteurs sont disponibles à partir du palier Solo.' }, { status: 403 });
  }

  // RLS : une action d'une autre organisation n'est pas trouvée.
  const { data: task } = await supabase
    .from('tasks')
    .select('id, organization_id, title, description, due_date, due_time, calendar_event_id')
    .eq('id', params.id)
    .maybeSingle();
  if (!task || task.organization_id !== org.id) return NextResponse.json({ error: 'Action introuvable.' }, { status: 404 });
  if (!task.due_date) return NextResponse.json({ error: 'Donnez d’abord une date à cette action.' }, { status: 400 });
  if (task.calendar_event_id) return NextResponse.json({ error: 'Cette action est déjà dans votre agenda.' }, { status: 409 });

  const connection = (await listConnections(supabase, org.id)).find(
    (c) => (c.provider === 'google' || c.provider === 'microsoft') && c.permissions.includes('calendar_write')
  );
  if (!connection) {
    return NextResponse.json(
      { error: 'Aucun agenda connecté avec le droit « Créer des rendez-vous ». Réglez-le page Connecteurs.' },
      { status: 400 }
    );
  }

  const time = normalizeTime(task.due_time);
  try {
    const start = time ? parisLocalToInstant(task.due_date, time) : undefined;
    const event = await createCalendarEvent(getAdminClient(), org.id, connection.provider as CalendarProvider, {
      title: task.title,
      description: task.description ?? '',
      ...(start
        ? { start, end: new Date(start.getTime() + TIMED_EVENT_MINUTES * 60_000) }
        : { allDayDate: task.due_date }),
    });
    const { error } = await supabase
      .from('tasks')
      .update({ calendar_event_id: event.id, calendar_event_url: event.url })
      .eq('id', task.id);
    if (error) throw new Error(error.message);
    logInfo('task.added_to_calendar', { taskId: task.id, provider: connection.provider });
    return NextResponse.json({ url: event.url });
  } catch (err) {
    const { message } = reportError('task.calendar_failed', err, { taskId: task.id, provider: connection.provider });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
