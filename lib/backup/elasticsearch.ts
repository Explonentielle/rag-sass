import { chown, mkdir, stat } from 'node:fs/promises';
import type { Client } from '@elastic/elasticsearch';
import { BackupError } from '@/lib/backup/errors';
import { backupStamp, selectRetained } from '@/lib/backup/retention';

// Instantanés Elasticsearch (roadmap V2 P6.17), incrémentaux, dans un dépôt fs monté aussi dans le conteneur backup (path.repo).

export const SNAPSHOT_REPOSITORY = 'corpus-backups';
/** Chemin du dépôt vu par Elasticsearch ; doit être celui de path.repo dans docker-compose.prod.yml. */
export const SNAPSHOT_LOCATION = '/usr/share/elasticsearch/snapshots';
export const SNAPSHOT_PREFIX = 'auto-';
/** Tous les index de données ; les index système (préfixe « . ») suivent les mises à jour d'Elasticsearch, pas les nôtres. */
export const SNAPSHOT_INDICES = '*,-.*';
/** Préfixe des index restaurés pour un essai, à côté des vrais (jamais d'alias sur eux). */
export const RESTORED_PREFIX = 'restored-';
/** Utilisateur et groupe du processus Elasticsearch dans l'image officielle. */
const ES_UID = 1000;
const ES_GID = 0;

const LONG_REQUEST = { requestTimeout: 2 * 3600_000, maxRetries: 0 };

export interface SnapshotSummary {
  name: string;
  time: number;
  state: string;
  indices: number;
}

export function snapshotName(now: Date): string {
  return `${SNAPSHOT_PREFIX}${backupStamp(now).toLowerCase()}`;
}

/** Le dossier monté est créé par Docker au nom de root : Elasticsearch ne pourrait pas y écrire sans ce changement. */
export async function ensureSnapshotDirOwnership(localDir: string): Promise<void> {
  await mkdir(localDir, { recursive: true });
  const info = await stat(localDir);
  if (info.uid === ES_UID) return;
  try {
    await chown(localDir, ES_UID, ES_GID);
  } catch (err) {
    throw new BackupError('es_repository_chown_failed', { code: (err as { code?: string }).code ?? null });
  }
}

/** Déclaration du dépôt, idempotente ; Elasticsearch vérifie à chaque fois qu'il peut y écrire. */
export async function ensureRepository(es: Client): Promise<void> {
  await es.snapshot.createRepository(
    { name: SNAPSHOT_REPOSITORY, verify: true, repository: { type: 'fs', settings: { location: SNAPSHOT_LOCATION, compress: true } } },
    { requestTimeout: 60_000, maxRetries: 0 }
  );
}

export async function listSnapshots(es: Client): Promise<SnapshotSummary[]> {
  try {
    const res = await es.snapshot.get({ repository: SNAPSHOT_REPOSITORY, snapshot: '_all' }, { requestTimeout: 60_000, maxRetries: 0 });
    return (res.snapshots ?? [])
      .map((s) => ({
        name: s.snapshot,
        time: Number(s.start_time_in_millis ?? Number.NaN),
        state: s.state ?? 'UNKNOWN',
        indices: s.indices?.length ?? 0,
      }))
      .sort((a, b) => b.time - a.time);
  } catch (err) {
    // Dépôt pas encore déclaré : aucun instantané, ce n'est pas une panne.
    if ((err as { meta?: { body?: { error?: { type?: string } } } }).meta?.body?.error?.type === 'repository_missing_exception') return [];
    throw err;
  }
}

/** Les instantanés automatiques à supprimer : ceux en échec, puis ceux hors de la rétention. Les manuels sont ignorés. */
export function snapshotsToDelete(snapshots: SnapshotSummary[]): string[] {
  const auto = snapshots.filter((s) => s.name.startsWith(SNAPSHOT_PREFIX));
  const failed = auto.filter((s) => s.state !== 'SUCCESS' && s.state !== 'IN_PROGRESS').map((s) => s.name);
  const { remove } = selectRetained(auto.filter((s) => s.state === 'SUCCESS').map((s) => ({ id: s.name, time: s.time })));
  return [...failed, ...remove.map((s) => s.id)];
}

export async function backupElasticsearch(
  es: Client,
  localRepositoryDir: string,
  now: Date
): Promise<{ snapshot: string; indices: number; shards: number; removed: number }> {
  await ensureSnapshotDirOwnership(localRepositoryDir);
  await ensureRepository(es);
  const name = snapshotName(now);
  const res = await es.snapshot.create(
    { repository: SNAPSHOT_REPOSITORY, snapshot: name, indices: SNAPSHOT_INDICES, include_global_state: false, wait_for_completion: true },
    LONG_REQUEST
  );
  const state = res.snapshot?.state;
  if (state !== 'SUCCESS') throw new BackupError('es_snapshot_not_successful', { state: state ?? null, failedShards: res.snapshot?.shards?.failed ?? null });

  const toDelete = snapshotsToDelete(await listSnapshots(es));
  if (toDelete.length) await es.snapshot.delete({ repository: SNAPSHOT_REPOSITORY, snapshot: toDelete.join(',') }, LONG_REQUEST);
  return { snapshot: name, indices: res.snapshot?.indices?.length ?? 0, shards: res.snapshot?.shards?.successful ?? 0, removed: toDelete.length };
}

/**
 * Restauration d'un instantané. « copy » : à côté des vrais index, sous le préfixe restored-, sans alias (sinon l'alias
 * de l'application viserait deux index et ses écritures échoueraient). « replace » : ferme les index existants du même
 * nom puis les remplace, alias compris ; les écritures faites depuis l'instantané sont perdues.
 */
export async function restoreSnapshot(
  es: Client,
  snapshot: string,
  mode: 'copy' | 'replace'
): Promise<{ indices: { name: string; documents: number }[] }> {
  const info = await es.snapshot.get({ repository: SNAPSHOT_REPOSITORY, snapshot }, { requestTimeout: 60_000, maxRetries: 0 });
  const snapshotIndices = (info.snapshots?.[0]?.indices ?? []).filter((name) => !name.startsWith('.'));
  if (!snapshotIndices.length) throw new BackupError('es_snapshot_empty', { snapshot });

  if (mode === 'replace') {
    const existing = [];
    for (const name of snapshotIndices) if (await es.indices.exists({ index: name })) existing.push(name);
    if (existing.length) await es.indices.close({ index: existing.join(',') });
  }

  const res = await es.snapshot.restore(
    {
      repository: SNAPSHOT_REPOSITORY,
      snapshot,
      indices: snapshotIndices.join(','),
      include_global_state: false,
      wait_for_completion: true,
      ...(mode === 'copy'
        ? { rename_pattern: '(.+)', rename_replacement: `${RESTORED_PREFIX}$1`, include_aliases: false }
        : { include_aliases: true }),
    },
    LONG_REQUEST
  );
  const restored = res.snapshot?.indices ?? [];
  const indices = [];
  for (const name of restored) {
    await es.indices.refresh({ index: name });
    indices.push({ name, documents: (await es.count({ index: name })).count });
  }
  return { indices };
}

/** Supprime les index d'essai restored-* (noms explicites : Elasticsearch refuse une suppression par motif). */
export async function deleteRestoredCopies(es: Client): Promise<string[]> {
  const rows = (await es.cat.indices({ index: `${RESTORED_PREFIX}*`, format: 'json', h: 'index' })) as { index?: string }[];
  const names = rows.map((row) => row.index).filter((name): name is string => !!name && name.startsWith(RESTORED_PREFIX));
  if (names.length) await es.indices.delete({ index: names.join(',') });
  return names;
}
