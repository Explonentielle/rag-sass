// Calculs de dates de l'agent (outil calculer_dates, docs/roadmap.md item 85) :
// faits par le code, les modèles se trompant souvent sur les durées. Dates
// civiles au format YYYY-MM-DD, calculées en UTC pour éviter tout décalage
// d'heure d'été. Sûr côté navigateur.

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DAY_MS = 86_400_000;

export function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  // Refuse le 2026-02-30 que Date décalerait au 2 mars.
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function describe(date: Date): string {
  return `${WEEKDAYS[date.getUTCDay()]} ${toIsoDate(date)}`;
}

/** Dimanche de Pâques (algorithme de Meeus/Jones/Butcher, calendrier grégorien). */
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

/** Les 11 jours fériés de France métropolitaine (hors Alsace-Moselle). */
export function frenchHolidays(year: number): Set<string> {
  const easter = easterSunday(year).getTime();
  const fixed = ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map((md) => `${year}-${md}`);
  const moving = [1, 39, 50].map((offset) => toIsoDate(new Date(easter + offset * DAY_MS))); // lundis de Pâques et de Pentecôte, Ascension
  return new Set([...fixed, ...moving]);
}

/** Jours ouvrés (lundi à vendredi, hors fériés) entre deux dates incluses. */
export function countWorkingDays(start: Date, end: Date): number {
  const [from, to] = start <= end ? [start, end] : [end, start];
  const holidays = new Map<number, Set<string>>();
  let count = 0;
  for (let t = from.getTime(); t <= to.getTime(); t += DAY_MS) {
    const day = new Date(t);
    const weekday = day.getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const year = day.getUTCFullYear();
    if (!holidays.has(year)) holidays.set(year, frenchHolidays(year));
    if (!holidays.get(year)!.has(toIsoDate(day))) count++;
  }
  return count;
}

/** Années, mois et jours entre deux dates (comme une ancienneté). */
export function diffYearsMonthsDays(start: Date, end: Date): { years: number; months: number; days: number } {
  const [from, to] = start <= end ? [start, end] : [end, start];
  let years = to.getUTCFullYear() - from.getUTCFullYear();
  let months = to.getUTCMonth() - from.getUTCMonth();
  let days = to.getUTCDate() - from.getUTCDate();
  if (days < 0) {
    months -= 1;
    days += new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 0)).getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

export type DateUnit = 'jours' | 'semaines' | 'mois' | 'annees';

/** Ajoute (ou retire) une durée ; un 31 qui n'existe pas devient le dernier jour du mois. */
export function addToDate(date: Date, amount: number, unit: DateUnit): Date {
  if (unit === 'jours') return new Date(date.getTime() + amount * DAY_MS);
  if (unit === 'semaines') return new Date(date.getTime() + amount * 7 * DAY_MS);
  const totalMonths = unit === 'mois' ? amount : amount * 12;
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + totalMonths, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return target;
}

function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${n} ${n > 1 ? pluralForm : singular}`;
}

/** Point d'entrée de l'outil : renvoie toujours une phrase, jamais d'exception. */
export function computeDates(args: Record<string, unknown>): string {
  const start = parseIsoDate(args.debut);
  if (!start) return 'Date de début invalide : utilisez le format AAAA-MM-JJ.';

  switch (args.operation) {
    case 'ecart': {
      const end = parseIsoDate(args.fin);
      if (!end) return 'Date de fin invalide : utilisez le format AAAA-MM-JJ.';
      const totalDays = Math.round(Math.abs(end.getTime() - start.getTime()) / DAY_MS);
      const { years, months, days } = diffYearsMonthsDays(start, end);
      return `Du ${describe(start)} au ${describe(end)} : ${plural(totalDays, 'jour')}, soit ${plural(years, 'an')}, ${months} mois et ${plural(days, 'jour')}.`;
    }
    case 'ajouter': {
      const amount = typeof args.quantite === 'number' && Number.isInteger(args.quantite) ? args.quantite : null;
      const unit = args.unite;
      if (amount === null) return 'Quantité manquante : un nombre entier, négatif pour retirer.';
      if (unit !== 'jours' && unit !== 'semaines' && unit !== 'mois' && unit !== 'annees') {
        return 'Unité inconnue : jours, semaines, mois ou annees.';
      }
      return `${describe(start)} ${amount >= 0 ? '+' : '−'} ${Math.abs(amount)} ${unit} = ${describe(addToDate(start, amount, unit))}.`;
    }
    case 'jours_ouvres': {
      const end = parseIsoDate(args.fin);
      if (!end) return 'Date de fin invalide : utilisez le format AAAA-MM-JJ.';
      return `Du ${describe(start)} au ${describe(end)} inclus : ${plural(countWorkingDays(start, end), 'jour ouvré', 'jours ouvrés')} (lundi à vendredi, jours fériés français déduits).`;
    }
    default:
      return 'Opération inconnue : ecart, ajouter ou jours_ouvres.';
  }
}
