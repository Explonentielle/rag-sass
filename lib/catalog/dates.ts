import { normalizeTerm } from '@/lib/rag/geo';

// Dates de départ d'une fiche (roadmap V2 P3.11) : texte libre (« tous les
// samedis de janvier à mars 2027 », « 8 et 22 janvier, 5 février 2027 »,
// « toute l'année »), lu par le code pour dire si une offre part un jour ou
// dans une période demandés. Le modèle ne savait pas faire ce lien.

const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
// Index de getUTCDay : dimanche = 0.
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTH = `(${MONTHS.join('|')})`;
const MAX_SCANNED_DAYS = 731;
const DAY_MS = 86_400_000;

type DateRule = (day: Date) => boolean;

function monthIndex(name: string): number {
  return MONTHS.indexOf(name);
}

function weekdayIndex(word: string): number {
  return WEEKDAYS.indexOf(word.replace(/s$/, ''));
}

/** Mois couverts par « de M1 à M2 [année] », passage d'année compris (décembre à avril). */
function inMonthRange(day: Date, from: number, to: number, year: number | null): boolean {
  const m = day.getUTCMonth();
  const y = day.getUTCFullYear();
  if (from <= to) return m >= from && m <= to && (year === null || y === year);
  if (year === null) return m >= from || m <= to;
  // « de novembre à mars 2027 » : novembre 2026 à mars 2027.
  return (m >= from && y === year - 1) || (m <= to && y === year);
}

function recurringRule(text: string): DateRule | null {
  const match = text.match(
    new RegExp(`^tous les (jours|lundis|mardis|mercredis|jeudis|vendredis|samedis|dimanches)(?: sauf (?:le )?(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?)?(?: de ${MONTH} a ${MONTH}(?: (\\d{4}))?)?$`)
  );
  if (!match) return null;
  const [, every, except, from, to, year] = match;
  const weekday = every === 'jours' ? null : weekdayIndex(every);
  const excluded = except ? weekdayIndex(except) : null;
  return (day) =>
    (weekday === null || day.getUTCDay() === weekday) &&
    (excluded === null || day.getUTCDay() !== excluded) &&
    (!from || inMonthRange(day, monthIndex(from), monthIndex(to), year ? Number(year) : null));
}

/** « [tous les samedis | départ libre] du 6 mars 2027 au 26 juin 2027 » : chaque jour de la période, ou seulement le jour de la semaine donné. */
function periodRule(text: string): DateRule | null {
  const match = text.match(
    new RegExp(
      `^(?:tous les (jours|lundis|mardis|mercredis|jeudis|vendredis|samedis|dimanches) |(?:depart libre|departs?|disponible) )?du (\\d{1,2})(?:er)? ${MONTH} (\\d{4}) au (\\d{1,2})(?:er)? ${MONTH} (\\d{4})$`
    )
  );
  if (!match) return null;
  const [, every, d1, m1, y1, d2, m2, y2] = match;
  const start = Date.UTC(Number(y1), monthIndex(m1), Number(d1));
  const end = Date.UTC(Number(y2), monthIndex(m2), Number(d2));
  const weekday = every && every !== 'jours' ? weekdayIndex(every) : null;
  return (day) => day.getTime() >= start && day.getTime() <= end && (weekday === null || day.getUTCDay() === weekday);
}

function listRule(text: string): DateRule | null {
  // Ponctuation déjà retirée : « 3, 10 et 24 février » est devenu « 3 10 et 24 fevrier ».
  const group = new RegExp(`\\b(\\d{1,2}(?:er)?(?:\\s+(?:et\\s+)?\\d{1,2}(?:er)?)*)\\s+${MONTH}(?:\\s+(\\d{4}))?`, 'g');
  const groups = [...text.matchAll(group)];
  if (groups.length === 0) return null;
  // L'année écrite à la fin vaut pour toute la liste (« 8 et 22 janvier, 5 février 2027 »).
  const lastYear = [...groups].reverse().find((g) => g[3])?.[3];
  const dates = groups.flatMap((g) =>
    (g[1].match(/\d{1,2}/g) ?? []).map((d) => ({ day: Number(d), month: monthIndex(g[2]), year: g[3] ?? lastYear ?? null }))
  );
  return (day) =>
    dates.some(
      (d) => d.day === day.getUTCDate() && d.month === day.getUTCMonth() && (d.year === null || Number(d.year) === day.getUTCFullYear())
    );
}

/** Règle des dates d'une fiche ; null quand le texte ne se lit pas (« selon le circuit »). */
export function parseDepartureDates(value: string): DateRule | null {
  // Dates en chiffres d'un export de tableur (08/02/2027, 2027-02-08) écrites en toutes lettres avant la lecture.
  const spelled = value
    .replace(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g, (whole, d, m, y) => (MONTHS[Number(m) - 1] ? ` ${Number(d)} ${MONTHS[Number(m) - 1]} ${y} ` : whole))
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (whole, y, m, d) => (MONTHS[Number(m) - 1] ? ` ${Number(d)} ${MONTHS[Number(m) - 1]} ${y} ` : whole));
  const text = normalizeTerm(spelled.replace(/[’']/g, ' ')).replace(/\bd (?=[a-z])/g, 'de ').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  if (/^(?:toute l annee|toutes (?:les )?dates|tous les jours|toute la saison|toute l annee \d{4})$/.test(text)) return () => true;
  return recurringRule(text) ?? periodRule(text) ?? listRule(text);
}

/** Jour ISO (AAAA-MM-JJ) en date UTC, null s'il est invalide. */
export function parseIsoDay(value: string): Date | null {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return day.getUTCMonth() === Number(match[2]) - 1 ? day : null;
}

/** Période demandée : un jour, ou début et fin (dans n'importe quel ordre). */
export function requestedPeriod(values: string[]): { start: Date; end: Date } | null {
  const days = values.map(parseIsoDay).filter((d): d is Date => d !== null);
  if (days.length === 0) return null;
  const times = days.map((d) => d.getTime());
  return { start: new Date(Math.min(...times)), end: new Date(Math.max(...times)) };
}

/** Vrai si la fiche part au moins un jour de la période ; null si ses dates ne se lisent pas. */
export function departsWithin(value: string, period: { start: Date; end: Date }): boolean | null {
  const rule = parseDepartureDates(value);
  if (!rule) return null;
  const last = Math.min(period.end.getTime(), period.start.getTime() + MAX_SCANNED_DAYS * DAY_MS);
  for (let t = period.start.getTime(); t <= last; t += DAY_MS) {
    if (rule(new Date(t))) return true;
  }
  return false;
}

/** Jour ISO en clair : 2027-02-13 → 13/02/2027. */
export function displayDay(value: string): string {
  const day = parseIsoDay(value);
  return day ? `${String(day.getUTCDate()).padStart(2, '0')}/${String(day.getUTCMonth() + 1).padStart(2, '0')}/${day.getUTCFullYear()}` : value;
}
