import type { SupabaseClient } from '@supabase/supabase-js';
import type { CalendarProvider, Database } from '@/types/database';
import { getAccessToken } from '@/lib/connections';
import type { BusyInterval } from '@/lib/calendarSlots';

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
  const token = await getAccessToken(admin, organizationId, provider);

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
