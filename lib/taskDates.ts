// Dates et heures des tâches, toutes exprimées en heure de Paris (le produit
// vise la France pour l'instant). Une tâche stocke une date (YYYY-MM-DD) et
// une heure facultative (HH:MM) « murales » : ce module les convertit en
// instants réels en tenant compte de l'heure d'été. Sûr côté navigateur : pas
// d'import serveur (voir lib/clientBundleSafety.test.ts).

export const TASK_TIME_ZONE = 'Europe/Paris';

/** Heure retenue pour rappeler une tâche qui a une date mais pas d'heure. */
export const DEFAULT_DUE_TIME = '09:00';

/**
 * Heure de Paris à partir de laquelle le résumé des tâches en retard peut
 * partir. Le cron quotidien de vercel.json (6h UTC) tombe à 7h ou 8h à Paris.
 */
export const OVERDUE_DIGEST_HOUR = 7;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidDueDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function isValidDueTime(value: string): boolean {
  return TIME_RE.test(value);
}

interface ParisParts {
  date: string;
  time: string;
  hour: number;
}

function parisParts(instant: Date): ParisParts {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TASK_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = Number(get('hour'));
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
    hour,
  };
}

/** Date du jour à Paris (YYYY-MM-DD). */
export function todayInParis(now: Date = new Date()): string {
  return parisParts(now).date;
}

/** Heure courante à Paris (0-23). */
export function hourInParis(now: Date = new Date()): number {
  return parisParts(now).hour;
}

/** Ajoute `days` jours à une date YYYY-MM-DD (négatif pour reculer). */
export function addDays(date: string, days: number): string {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Date invalide: ${date}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return d.toISOString().slice(0, 10);
}

// Décalage (ms) de Paris par rapport à UTC à l'instant donné.
function parisOffsetMs(instant: Date): number {
  const p = parisParts(instant);
  const [y, mo, d] = p.date.split('-').map(Number);
  const [h, mi] = p.time.split(':').map(Number);
  return Date.UTC(y, mo - 1, d, h, mi) - Math.floor(instant.getTime() / 60_000) * 60_000;
}

/** Instant réel correspondant à « date + heure » lues à Paris. */
export function parisLocalToInstant(date: string, time: string): Date {
  const dm = DATE_RE.exec(date);
  const tm = TIME_RE.exec(time);
  if (!dm || !tm) throw new Error(`Date ou heure invalide: ${date} ${time}`);
  const naive = Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), Number(tm[1]), Number(tm[2]));
  // Deux passes : le décalage dépend de l'instant, qui dépend du décalage
  // (utile autour des changements d'heure).
  let instant = new Date(naive - parisOffsetMs(new Date(naive)));
  instant = new Date(naive - parisOffsetMs(instant));
  return instant;
}

/** Échéance d'une tâche en instant réel (sans heure : DEFAULT_DUE_TIME). */
export function dueInstant(dueDate: string, dueTime: string | null): Date {
  return parisLocalToInstant(dueDate, normalizeTime(dueTime) ?? DEFAULT_DUE_TIME);
}

/** Postgres renvoie une colonne `time` sous la forme HH:MM:SS : on garde HH:MM. */
export function normalizeTime(value: string | null): string | null {
  if (!value) return null;
  const short = value.slice(0, 5);
  return isValidDueTime(short) ? short : null;
}

export const REMINDER_OPTIONS = [
  { value: 'none', label: 'Aucun rappel', minutes: null },
  { value: '0', label: "À l'échéance", minutes: 0 },
  { value: '60', label: '1 h avant', minutes: 60 },
  { value: '1440', label: 'La veille', minutes: 1440 },
] as const;

export const ALLOWED_REMINDER_MINUTES: readonly number[] = [0, 60, 1440];

export function isAllowedReminderMinutes(value: unknown): value is number {
  return typeof value === 'number' && ALLOWED_REMINDER_MINUTES.includes(value);
}

/** Instant où le rappel doit partir, ou null si la tâche n'a pas de rappel ou d'échéance. */
export function reminderInstant(
  dueDate: string | null,
  dueTime: string | null,
  remindBeforeMinutes: number | null
): Date | null {
  if (!dueDate || remindBeforeMinutes === null) return null;
  return new Date(dueInstant(dueDate, dueTime).getTime() - remindBeforeMinutes * 60_000);
}

/** Vrai si l'échéance (date + heure éventuelle) est dépassée. */
export function isTaskOverdue(
  dueDate: string | null,
  dueTime: string | null,
  now: Date = new Date()
): boolean {
  if (!dueDate) return false;
  const time = normalizeTime(dueTime);
  // Sans heure, la tâche est due toute la journée : en retard seulement le lendemain.
  if (!time) return dueDate < todayInParis(now);
  return dueInstant(dueDate, time).getTime() < now.getTime();
}

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** « aujourd'hui », « demain », « vendredi 21/11 » ou « 21/11/2026 », avec l'heure si elle existe. */
export function formatDue(dueDate: string, dueTime: string | null, now: Date = new Date()): string {
  const today = todayInParis(now);
  const [y, m, d] = dueDate.split('-').map(Number);
  const ddmm = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  let label: string;
  if (dueDate === today) label = "aujourd'hui";
  else if (dueDate === addDays(today, 1)) label = 'demain';
  else if (dueDate === addDays(today, -1)) label = 'hier';
  else if (dueDate > today && dueDate <= addDays(today, 6)) {
    label = `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${ddmm}`;
  } else {
    label = `${ddmm}/${y}`;
  }
  const time = normalizeTime(dueTime);
  return time ? `${label} à ${time.replace(':', 'h')}` : label;
}

export function reminderLabel(remindBeforeMinutes: number | null): string | null {
  const option = REMINDER_OPTIONS.find((o) => o.minutes === remindBeforeMinutes);
  return option && option.minutes !== null ? `Rappel : ${option.label.toLowerCase()}` : null;
}
