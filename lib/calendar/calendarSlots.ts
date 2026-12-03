import { addDays, isValidDueDate, isValidDueTime, parisLocalToInstant, todayInParis } from '@/lib/tasks/taskDates';

// Calculs de disponibilité pour les demandes de rendez-vous (docs/roadmap.md
// item 80) : heures de Paris, heures ouvrées en semaine. Sûr côté navigateur.

export interface BusyInterval {
  start: Date;
  end: Date;
}

export const BUSINESS_HOURS = { start: 9, end: 18 };
const SLOT_STEP_MINUTES = 30;
const MIN_NOTICE_MINUTES = 60;
const MAX_SLOTS = 8;

/** Lit « YYYY-MM-DDTHH:MM » (heure de Paris) ; null si le format est invalide. */
export function parseParisDateTime(value: string): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(value.trim());
  if (!match || !isValidDueDate(match[1]) || !isValidDueTime(match[2])) return null;
  return parisLocalToInstant(match[1], match[2]);
}

export function overlaps(busy: BusyInterval[], start: Date, end: Date): boolean {
  return busy.some((b) => b.start.getTime() < end.getTime() && b.end.getTime() > start.getTime());
}

function isWeekend(date: string): boolean {
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 || day === 6;
}

export type SlotCheck = { ok: true } | { ok: false; reason: 'past' | 'outside_hours' | 'busy' };

/** Le créneau demandé est-il dans le futur, en heures ouvrées, et libre ? */
export function checkSlot(busy: BusyInterval[], start: Date, durationMinutes: number, now: Date): SlotCheck {
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  if (start.getTime() < now.getTime() + MIN_NOTICE_MINUTES * 60_000) return { ok: false, reason: 'past' };

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(start);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const date = `${get('year')}-${get('month')}-${get('day')}`;
  const startMinutes = Number(get('hour')) * 60 + Number(get('minute'));
  if (
    isWeekend(date) ||
    startMinutes < BUSINESS_HOURS.start * 60 ||
    startMinutes + durationMinutes > BUSINESS_HOURS.end * 60
  ) {
    return { ok: false, reason: 'outside_hours' };
  }
  return overlaps(busy, start, end) ? { ok: false, reason: 'busy' } : { ok: true };
}

/** Créneaux libres d'une journée (heures ouvrées, pas de 30 minutes). */
export function freeSlotsForDay(busy: BusyInterval[], date: string, durationMinutes: number, now: Date): Date[] {
  if (!isValidDueDate(date) || isWeekend(date)) return [];
  const slots: Date[] = [];
  for (let minutes = BUSINESS_HOURS.start * 60; minutes + durationMinutes <= BUSINESS_HOURS.end * 60; minutes += SLOT_STEP_MINUTES) {
    const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    const start = parisLocalToInstant(date, time);
    if (checkSlot(busy, start, durationMinutes, now).ok) slots.push(start);
    if (slots.length >= MAX_SLOTS) break;
  }
  return slots;
}

/** Plage à interroger pour une journée donnée (minuit à minuit, heure de Paris). */
export function dayRange(date: string): { from: Date; to: Date } {
  return { from: parisLocalToInstant(date, '00:00'), to: parisLocalToInstant(addDays(date, 1), '00:00') };
}

export function formatParisDateTime(instant: Date): string {
  return instant.toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatParisTime(instant: Date): string {
  return instant.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
}

export { todayInParis };
