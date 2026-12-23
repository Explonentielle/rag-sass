import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BackupError } from '@/lib/backup/errors';
import type { Database } from '@/types/database';

// Copie incrémentale de tous les compartiments Storage (roadmap V2 P6.17) ; objet disparu gardé 30 jours ; état dans index.json.

type Admin = SupabaseClient<Database>;

export const DELETED_RETENTION_DAYS = 30;
const DAY_MS = 24 * 3600_000;
const LIST_PAGE = 1000;
const DOWNLOAD_CONCURRENCY = 4;

export interface RemoteObject {
  bucket: string;
  path: string;
  size: number;
  updatedAt: string;
  mimetype: string | null;
}

export interface IndexEntry {
  size: number;
  updatedAt: string;
  mimetype: string | null;
  /** Date à laquelle l'objet a été vu absent de Supabase pour la première fois. */
  deletedAt?: string;
}

export interface BucketConfig {
  public: boolean;
  fileSizeLimit: number | null;
  allowedMimeTypes: string[] | null;
}

export interface StorageIndex {
  version: 1;
  buckets: Record<string, BucketConfig>;
  objects: Record<string, IndexEntry>;
}

export const objectKey = (bucket: string, objectPath: string) => `${bucket}/${objectPath}`;

export interface StoragePlan {
  download: RemoteObject[];
  unchanged: string[];
  newlyDeleted: string[];
  purge: string[];
}

/** Décision pure : quoi télécharger, quoi marquer supprimé, quoi effacer définitivement de la copie. */
export function planStorageSync(
  objects: Record<string, IndexEntry>,
  remote: RemoteObject[],
  now: number,
  hasLocalFile: (key: string) => boolean
): StoragePlan {
  const plan: StoragePlan = { download: [], unchanged: [], newlyDeleted: [], purge: [] };
  const seen = new Set<string>();
  for (const object of remote) {
    const key = objectKey(object.bucket, object.path);
    seen.add(key);
    const previous = objects[key];
    const same = previous && previous.size === object.size && previous.updatedAt === object.updatedAt && hasLocalFile(key);
    if (same) plan.unchanged.push(key);
    else plan.download.push(object);
  }
  for (const [key, entry] of Object.entries(objects)) {
    if (seen.has(key)) continue;
    if (!entry.deletedAt) plan.newlyDeleted.push(key);
    else if (now - Date.parse(entry.deletedAt) > DELETED_RETENTION_DAYS * DAY_MS) plan.purge.push(key);
  }
  return plan;
}

/** Nom d'objet utilisable comme chemin local : ni segment vide, ni « . » ou « .. » (qui sortirait de la copie). */
export function isSafeKey(key: string): boolean {
  return !!key && !key.includes('\0') && key.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

/** Chemin local d'un objet, refusé s'il sortait du dossier de la copie. */
export function localPathFor(root: string, key: string): string {
  const resolved = path.resolve(root, key);
  if (!isSafeKey(key) || !resolved.startsWith(path.resolve(root) + path.sep)) throw new BackupError('storage_unsafe_path');
  return resolved;
}

export async function loadStorageIndex(file: string): Promise<StorageIndex> {
  try {
    const parsed = JSON.parse(await readFile(file, 'utf-8')) as StorageIndex;
    if (parsed?.version === 1 && parsed.objects && parsed.buckets) return parsed;
  } catch {
    // Première copie, ou index illisible : tout sera comparé aux fichiers présents et retéléchargé au besoin.
  }
  return { version: 1, buckets: {}, objects: {} };
}

async function saveStorageIndex(file: string, index: StorageIndex): Promise<void> {
  await writeFile(`${file}.tmp`, JSON.stringify(index), 'utf-8');
  await rename(`${file}.tmp`, file);
}

/** Tous les objets d'un compartiment, sous-dossiers et pages compris ; une erreur de lecture arrête tout (pas de faux « supprimé »). */
export async function listBucketObjects(admin: Admin, bucket: string): Promise<RemoteObject[]> {
  const objects: RemoteObject[] = [];
  const folders = [''];
  while (folders.length) {
    const prefix = folders.pop()!;
    for (let offset = 0; ; offset += LIST_PAGE) {
      const { data, error } = await admin.storage
        .from(bucket)
        .list(prefix, { limit: LIST_PAGE, offset, sortBy: { column: 'name', order: 'asc' } });
      if (error) throw new BackupError('storage_list_failed', { bucket });
      for (const entry of data ?? []) {
        const objectPath = prefix ? `${prefix}/${entry.name}` : entry.name;
        // Un dossier n'a pas d'identifiant dans la liste du Storage.
        if (entry.id === null) {
          folders.push(objectPath);
          continue;
        }
        const metadata = (entry.metadata ?? {}) as { size?: unknown; mimetype?: unknown };
        objects.push({
          bucket,
          path: objectPath,
          size: Number(metadata.size ?? 0),
          updatedAt: entry.updated_at ?? entry.created_at ?? '',
          mimetype: typeof metadata.mimetype === 'string' ? metadata.mimetype : null,
        });
      }
      if (!data || data.length < LIST_PAGE) break;
    }
  }
  return objects;
}

async function inPool<T>(items: T[], concurrency: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) await work(items[next++]);
  });
  await Promise.all(workers);
}

export async function backupStorage(
  admin: Admin,
  root: string,
  now: Date
): Promise<{
  buckets: number;
  objects: number;
  downloaded: number;
  downloadedBytes: number;
  markedDeleted: number;
  purged: number;
  unsafe: number;
  failed: number;
}> {
  const filesRoot = path.join(root, 'files');
  const indexFile = path.join(root, 'index.json');
  await mkdir(filesRoot, { recursive: true });
  const index = await loadStorageIndex(indexFile);

  const { data: buckets, error } = await admin.storage.listBuckets();
  if (error || !buckets) throw new BackupError('storage_buckets_failed');
  const remote: RemoteObject[] = [];
  let unsafe = 0;
  for (const bucket of buckets) {
    index.buckets[bucket.id] = {
      public: bucket.public,
      fileSizeLimit: bucket.file_size_limit ?? null,
      allowedMimeTypes: bucket.allowed_mime_types ?? null,
    };
    for (const object of await listBucketObjects(admin, bucket.id)) {
      if (isSafeKey(objectKey(object.bucket, object.path))) remote.push(object);
      else unsafe++;
    }
  }

  const plan = planStorageSync(index.objects, remote, now.getTime(), (key) => existsSync(localPathFor(filesRoot, key)));
  for (const key of plan.unchanged) delete index.objects[key].deletedAt;

  let downloadedBytes = 0;
  let failed = 0;
  await inPool(plan.download, DOWNLOAD_CONCURRENCY, async (object) => {
    const key = objectKey(object.bucket, object.path);
    try {
      const target = localPathFor(filesRoot, key);
      const { data, error: downloadError } = await admin.storage.from(object.bucket).download(object.path);
      if (downloadError || !data) throw new BackupError('storage_download_failed');
      const bytes = Buffer.from(await data.arrayBuffer());
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(`${target}.part`, bytes);
      await rename(`${target}.part`, target);
      downloadedBytes += bytes.length;
      index.objects[key] = { size: object.size, updatedAt: object.updatedAt, mimetype: object.mimetype };
    } catch {
      // Objet laissé hors de l'index : il sera retenté au prochain passage ; le passage est compté en échec.
      failed++;
    }
  });

  const nowIso = now.toISOString();
  for (const key of plan.newlyDeleted) index.objects[key].deletedAt = nowIso;
  for (const key of plan.purge) {
    await rm(localPathFor(filesRoot, key), { force: true }).catch(() => undefined);
    delete index.objects[key];
  }
  await saveStorageIndex(indexFile, index);

  const result = {
    buckets: buckets.length,
    objects: remote.length,
    downloaded: plan.download.length - failed,
    downloadedBytes,
    markedDeleted: plan.newlyDeleted.length,
    purged: plan.purge.length,
    unsafe,
    failed,
  };
  if (failed) throw new BackupError('storage_downloads_failed', result);
  return result;
}

/**
 * Remet les fichiers de la copie dans le projet Supabase des variables d'environnement (le même après un incident, ou
 * un nouveau projet) : crée les compartiments manquants avec leurs réglages, envoie les objets absents ou de taille
 * différente (tous avec overwrite). Ne supprime jamais rien côté Supabase. Les objets marqués supprimés sont ignorés.
 */
export async function restoreStorage(
  admin: Admin,
  root: string,
  options: { overwrite: boolean; bucket?: string }
): Promise<{ buckets: number; uploaded: number; skipped: number; failed: number }> {
  const filesRoot = path.join(root, 'files');
  const index = await loadStorageIndex(path.join(root, 'index.json'));
  const bucketIds = Object.keys(index.buckets).filter((id) => !options.bucket || id === options.bucket);
  if (!bucketIds.length) throw new BackupError('storage_restore_nothing');

  const { data: existing, error } = await admin.storage.listBuckets();
  if (error || !existing) throw new BackupError('storage_buckets_failed');
  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  for (const id of bucketIds) {
    const config = index.buckets[id];
    if (!existing.some((b) => b.id === id)) {
      const { error: createError } = await admin.storage.createBucket(id, {
        public: config.public,
        fileSizeLimit: config.fileSizeLimit ?? undefined,
        allowedMimeTypes: config.allowedMimeTypes ?? undefined,
      });
      if (createError) throw new BackupError('storage_bucket_create_failed', { bucket: id });
    }
    const present = new Map((await listBucketObjects(admin, id)).map((o) => [o.path, o.size]));
    const entries = Object.entries(index.objects).filter(([key, entry]) => key.startsWith(`${id}/`) && !entry.deletedAt);
    await inPool(entries, DOWNLOAD_CONCURRENCY, async ([key, entry]) => {
      const objectPath = key.slice(id.length + 1);
      if (!options.overwrite && present.get(objectPath) === entry.size) {
        skipped++;
        return;
      }
      try {
        const body = await readFile(localPathFor(filesRoot, key));
        const { error: uploadError } = await admin.storage
          .from(id)
          .upload(objectPath, body, { upsert: true, contentType: entry.mimetype ?? undefined });
        if (uploadError) throw new BackupError('storage_upload_failed');
        uploaded++;
      } catch {
        failed++;
      }
    });
  }
  return { buckets: bucketIds.length, uploaded, skipped, failed };
}

/** Résumé de la copie pour le mode verify : nombres et tailles, sans aucun nom de fichier. */
export async function summarizeStorageCopy(root: string): Promise<{ live: number; deleted: number; bytes: number; buckets: number; indexed: boolean }> {
  const indexFile = path.join(root, 'index.json');
  const indexed = existsSync(indexFile);
  const index = await loadStorageIndex(indexFile);
  let live = 0;
  let deleted = 0;
  let bytes = 0;
  for (const entry of Object.values(index.objects)) {
    if (entry.deletedAt) deleted++;
    else live++;
    bytes += entry.size;
  }
  return { live, deleted, bytes, buckets: Object.keys(index.buckets).length, indexed };
}
