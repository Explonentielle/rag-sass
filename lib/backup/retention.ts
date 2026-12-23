// Rétention et calendrier des sauvegardes (roadmap V2 P6.17) : fonctions pures, testées sans disque ni réseau.

const DAY_MS = 24 * 3600_000;

export interface RetentionPolicy {
  daily: number;
  weekly: number;
}

/** 7 quotidiennes et 4 hebdomadaires : environ 4 semaines d'historique, au plus 11 copies. */
export const DEFAULT_RETENTION: RetentionPolicy = { daily: 7, weekly: 4 };

export interface Dated {
  id: string;
  time: number;
}

function dayKey(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

/** Semaine ISO (lundi au dimanche, UTC), par exemple « 2026-W52 ». */
export function isoWeekKey(time: number): string {
  const d = new Date(time);
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((thursday.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/**
 * Garde la plus récente de chacun des N derniers jours ayant une sauvegarde, et la plus récente de chacune des M
 * dernières semaines ayant une sauvegarde. Compter en jours « ayant une sauvegarde » plutôt qu'en jours du calendrier
 * évite de tout effacer après une interruption. Une date illisible est gardée, jamais supprimée par défaut.
 */
export function selectRetained<T extends Dated>(items: T[], policy: RetentionPolicy = DEFAULT_RETENTION): { keep: T[]; remove: T[] } {
  const valid = items.filter((item) => Number.isFinite(item.time)).sort((a, b) => b.time - a.time);
  const keepIds = new Set(items.filter((item) => !Number.isFinite(item.time)).map((item) => item.id));
  const pick = (keyOf: (time: number) => string, count: number) => {
    const seen = new Set<string>();
    for (const item of valid) {
      const key = keyOf(item.time);
      if (seen.has(key)) continue;
      if (seen.size >= count) break;
      seen.add(key);
      keepIds.add(item.id);
    }
  };
  pick(dayKey, policy.daily);
  pick(isoWeekKey, policy.weekly);
  return {
    keep: items.filter((item) => keepIds.has(item.id)),
    remove: items.filter((item) => !keepIds.has(item.id)),
  };
}

/** Dossiers datés « AAAA-MM-JJ » plus vieux que maxAgeDays ; tout autre nom est ignoré. */
export function expiredDatedFolders(names: string[], now: number, maxAgeDays: number): string[] {
  return names.filter((name) => {
    const match = name.replace(/\/$/, '').match(/^(\d{4}-\d{2}-\d{2})$/);
    if (!match) return false;
    const time = Date.parse(`${match[1]}T00:00:00Z`);
    return Number.isFinite(time) && now - time > maxAgeDays * DAY_MS;
  });
}

/** Horodatage compact et triable, utilisable dans un nom de fichier : « 2026-12-23T021500Z ». */
export function backupStamp(now: Date): string {
  return now.toISOString().replace(/[:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function parseBackupStamp(stamp: string): number {
  const match = stamp.match(/^(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})(\d{2})Z$/i);
  if (!match) return Number.NaN;
  return Date.parse(`${match[1]}T${match[2]}:${match[3]}:${match[4]}Z`);
}

/** Prochaine heure pile hourUtc strictement après now. */
export function nextScheduledRun(now: number, hourUtc: number): number {
  const d = new Date(now);
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hourUtc);
  return today > now ? today : today + DAY_MS;
}

export const RETRY_DELAY_MS = 2 * 3600_000;
export const STARTUP_DELAY_MS = 2 * 60_000;
/** Au-delà, la dernière réussite est trop vieille : rattrapage au démarrage du service. */
export const CATCH_UP_AFTER_MS = 25 * 3600_000;

/** Au démarrage : rattrapage rapide si aucune réussite récente (redémarrage pendant l'heure prévue), sinon l'heure prévue. */
export function firstRunAt(now: number, hourUtc: number, lastSuccessAt: number | null): number {
  if (lastSuccessAt === null || now - lastSuccessAt > CATCH_UP_AFTER_MS) return now + STARTUP_DELAY_MS;
  return nextScheduledRun(now, hourUtc);
}

/** Après un passage : l'heure prévue ; après un premier échec, un seul nouvel essai 2 heures plus tard. */
export function nextRunAfter(now: number, hourUtc: number, ok: boolean, consecutiveFailures: number): number {
  const scheduled = nextScheduledRun(now, hourUtc);
  if (ok || consecutiveFailures !== 1) return scheduled;
  return Math.min(now + RETRY_DELAY_MS, scheduled);
}
