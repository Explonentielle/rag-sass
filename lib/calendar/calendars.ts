import type { SupabaseClient } from '@supabase/supabase-js';
import type { CalendarProvider, Database } from '@/types/database';
import { getAccessToken } from '@/lib/connectors/connections';
import type { BusyInterval } from '@/lib/calendar/calendarSlots';

// Lecture des créneaux occupés d'un agenda connecté (docs/roadmap.md item 80).
// Seuls les horaires occupés sont lus, jamais le contenu des événements.
// Serveur uniquement.

export async function getBusyIntervals(
  admin: SupabaseClient<Database>,
  organizationId: string,
  provider: CalendarProvider,
  from: Date,
  to: Date
): Promise<BusyInterval[]> {
  const token = await getAccessToken(admin, organizationId, provider, 'calendar_read');

  if (provider === 'google') {
    const res = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: 'primary' }] }),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`google freeBusy ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
    const body = (await res.json()) as { calendars?: Record<string, { busy?: { start: string; end: string }[] }> };
    return (body.calendars?.primary?.busy ?? []).map((b) => ({ start: new Date(b.start), end: new Date(b.end) }));
  }

  const params = new URLSearchParams({
    startDateTime: from.toISOString(),
    endDateTime: to.toISOString(),
    $select: 'start,end,showAs,isCancelled',
    $top: '200',
  });
  const res = await fetch(`https://graph.microsoft.com/v1.0/me/calendarView?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}`, Prefer: 'outlook.timezone="UTC"' },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`graph calendarView ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
  const body = (await res.json()) as {
    value?: { start: { dateTime: string }; end: { dateTime: string }; showAs?: string; isCancelled?: boolean }[];
  };
  return (body.value ?? [])
    .filter((e) => !e.isCancelled && e.showAs !== 'free')
    .map((e) => ({ start: new Date(`${e.start.dateTime.replace(/Z?$/, '')}Z`), end: new Date(`${e.end.dateTime.replace(/Z?$/, '')}Z`) }));
}

export interface CalendarEventInput {
  title: string;
  description: string;
  /** Rendez-vous à heure fixe. */
  start?: Date;
  end?: Date;
  /** Ou journée entière, AAAA-MM-JJ (heure de Paris). */
  allDayDate?: string;
  /** Invités : ils reçoivent l'invitation de Google ou d'Outlook. */
  attendees?: string[];
}

function nextDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Crée un événement dans l'agenda principal du compte connecté
 * (docs/roadmap.md item 83). Exige le droit « Créer des rendez-vous ».
 */
export async function createCalendarEvent(
  admin: SupabaseClient<Database>,
  organizationId: string,
  provider: CalendarProvider,
  input: CalendarEventInput
): Promise<{ id: string; url: string | null }> {
  const token = await getAccessToken(admin, organizationId, provider, 'calendar_write');
  const attendees = (input.attendees ?? []).slice(0, 10);
  const title = input.title.slice(0, 250);
  const description = input.description.slice(0, 4000);

  if (provider === 'google') {
    const when = input.allDayDate
      ? { start: { date: input.allDayDate }, end: { date: nextDay(input.allDayDate) } }
      : {
          start: { dateTime: input.start!.toISOString(), timeZone: 'Europe/Paris' },
          end: { dateTime: input.end!.toISOString(), timeZone: 'Europe/Paris' },
        };
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=${attendees.length ? 'all' : 'none'}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ summary: title, description, ...when, attendees: attendees.map((email) => ({ email })) }),
        cache: 'no-store',
      }
    );
    if (!res.ok) throw new Error(`google events.insert ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
    const body = (await res.json()) as { id?: string; htmlLink?: string };
    return { id: String(body.id ?? ''), url: body.htmlLink ?? null };
  }

  const utc = (d: Date) => ({ dateTime: d.toISOString().replace(/Z$/, ''), timeZone: 'UTC' });
  const when = input.allDayDate
    ? {
        isAllDay: true,
        start: { dateTime: `${input.allDayDate}T00:00:00`, timeZone: 'Europe/Paris' },
        end: { dateTime: `${nextDay(input.allDayDate)}T00:00:00`, timeZone: 'Europe/Paris' },
      }
    : { start: utc(input.start!), end: utc(input.end!) };
  const res = await fetch('https://graph.microsoft.com/v1.0/me/events', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subject: title,
      body: { contentType: 'text', content: description },
      ...when,
      attendees: attendees.map((address) => ({ emailAddress: { address }, type: 'required' })),
    }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`graph create event ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
  const body = (await res.json()) as { id?: string; webLink?: string };
  return { id: String(body.id ?? ''), url: body.webLink ?? null };
}
