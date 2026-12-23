import type { Client } from '@elastic/elasticsearch';
import { errorFields } from '@/lib/backup/errors';
import { listSnapshots, SNAPSHOT_PREFIX, type SnapshotSummary } from '@/lib/backup/elasticsearch';
import type { OffsiteSetting } from '@/lib/backup/offsite';
import { listPgRuns, type PgRun } from '@/lib/backup/postgres';
import { readStatus, type BackupPaths, type BackupStatus } from '@/lib/backup/run';
import { summarizeStorageCopy } from '@/lib/backup/storage';

// Mode verify de scripts/backup.mts (roadmap V2 P6.17) : sauvegardes présentes et leur âge, en lecture seule.

export interface BackupInventory {
  snapshots: SnapshotSummary[] | { error: Record<string, unknown> };
  pgRuns: PgRun[];
  storage: { live: number; deleted: number; bytes: number; buckets: number; indexed: boolean };
  status: BackupStatus;
  offsite: OffsiteSetting['status'];
}

export async function collectInventory(es: Client, paths: BackupPaths, offsite: OffsiteSetting): Promise<BackupInventory> {
  let snapshots: BackupInventory['snapshots'];
  try {
    snapshots = await listSnapshots(es);
  } catch (err) {
    snapshots = { error: errorFields(err) };
  }
  return {
    snapshots,
    pgRuns: await listPgRuns(paths.postgres),
    storage: await summarizeStorageCopy(paths.storage),
    status: await readStatus(paths.status),
    offsite: offsite.status,
  };
}

export function formatAge(ms: number): string {
  if (!Number.isFinite(ms)) return 'date inconnue';
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h`;
  return `${Math.round(hours / 24)} j`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  const units = ['Ko', 'Mo', 'Go', 'To'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

/** Rapport lisible : une section par type de sauvegarde, la plus récente en premier. */
export function formatInventory(inv: BackupInventory, now: number): string[] {
  const lines: string[] = [];
  const last = inv.status.lastSuccessAt ? Date.parse(inv.status.lastSuccessAt) : null;
  lines.push(`Dernière sauvegarde complète réussie : ${last === null ? 'jamais' : `il y a ${formatAge(now - last)} (${inv.status.lastSuccessAt})`}`);
  if (inv.status.lastRun && !inv.status.lastRun.ok) {
    const failed = inv.status.lastRun.steps.filter((s) => !s.ok).map((s) => s.step);
    lines.push(`Dernier passage en échec (${inv.status.lastRun.finishedAt}) : ${failed.join(', ')}`);
  }

  lines.push('', 'Elasticsearch (instantanés) :');
  if ('error' in inv.snapshots) lines.push(`  illisibles (${JSON.stringify(inv.snapshots.error)})`);
  else if (!inv.snapshots.length) lines.push('  aucun');
  else {
    for (const s of inv.snapshots) {
      const manual = s.name.startsWith(SNAPSHOT_PREFIX) ? '' : ' (manuel)';
      lines.push(`  ${s.name}  ${s.state}  ${s.indices} index  il y a ${formatAge(now - s.time)}${manual}`);
    }
  }

  lines.push('', 'Base Supabase (pg_dump) :');
  if (!inv.pgRuns.length) lines.push('  aucune');
  for (const run of inv.pgRuns) {
    const files = run.files.map((f) => `${f.name} ${formatBytes(f.bytes)}`).join(', ');
    lines.push(`  ${run.stamp}  il y a ${formatAge(now - run.time)}  ${files || 'dossier vide'}`);
  }

  lines.push('', 'Fichiers Storage (copie locale) :');
  if (!inv.storage.indexed) lines.push('  aucune copie');
  else {
    lines.push(
      `  ${inv.storage.buckets} compartiments, ${inv.storage.live} fichiers, ${inv.storage.deleted} supprimés côté Supabase gardés 30 jours, ${formatBytes(inv.storage.bytes)}`
    );
  }

  lines.push('', 'Copie hors du VPS :');
  if (inv.offsite === 'ok') {
    const step = inv.status.lastRun?.steps.find((s) => s.step === 'offsite');
    lines.push(`  configurée ; dernier envoi : ${step ? (step.ok ? 'réussi' : 'en échec') : 'jamais'}`);
  } else if (inv.offsite === 'incomplete') lines.push('  configuration incomplète (variables BACKUP_S3_* manquantes)');
  else lines.push('  NON configurée : les sauvegardes sont seulement sur le disque du VPS');
  return lines;
}
