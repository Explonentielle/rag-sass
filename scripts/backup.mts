// Sauvegardes de la production sur le VPS (roadmap V2 P6.17), service `backup` de docker-compose.prod.yml ; modes dans USAGE.
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import { getEsClient } from '../lib/rag/elasticsearch';
import { logError, logInfo, logWarn } from '../lib/logger';
import { createHeartbeat, BACKUP_HEARTBEAT_NAME } from '../lib/monitoring/heartbeat';
import { BackupError, errorFields } from '../lib/backup/errors';
import { backupElasticsearch, deleteRestoredCopies, restoreSnapshot } from '../lib/backup/elasticsearch';
import { backupPostgres } from '../lib/backup/postgres';
import { backupStorage, restoreStorage } from '../lib/backup/storage';
import { fetchOffsite, offsiteConfigFromEnv, syncOffsite } from '../lib/backup/offsite';
import { backupPaths, readStatus, runBackup, type BackupSteps } from '../lib/backup/run';
import { firstRunAt, nextRunAfter } from '../lib/backup/retention';
import { collectInventory, formatInventory } from '../lib/backup/verify';

const USAGE = [
  'Modes (docs/deployment.md, section « Sauvegardes et restauration ») :',
  '  loop                     passage quotidien à BACKUP_HOUR_UTC, rattrapage au démarrage si le dernier a plus de 25 heures (défaut)',
  '  once                     un passage tout de suite : Elasticsearch, base, fichiers, copie hors du VPS',
  '  verify                   liste les sauvegardes présentes et leur âge, sans rien modifier',
  '  restore-es <instantané>  restaure en copie restored-*, sans toucher aux vrais index ; --replace remplace les vrais',
  '  restore-es-cleanup       supprime les index restored-* d’un essai',
  '  restore-storage          renvoie les fichiers de la copie vers le projet Supabase configuré (--overwrite, --bucket=<id>)',
  '  offsite-fetch            recopie la copie hors du VPS dans le dossier local (nouveau VPS)',
];

const paths = backupPaths(process.env.BACKUP_DIR || '/backups');
const hourUtc = Math.min(23, Math.max(0, Number.parseInt(process.env.BACKUP_HOUR_UTC ?? '2', 10) || 0));
const LOCKED_RETRY_MS = 30 * 60_000;

const admin = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const es = getEsClient();
const offsite = offsiteConfigFromEnv(process.env);

function steps(): BackupSteps {
  const now = new Date();
  return {
    elasticsearch: () => backupElasticsearch(es, paths.elasticsearch, now),
    postgres: () => backupPostgres(paths.postgres, process.env.SUPABASE_DB_URL, now),
    storage: () => backupStorage(admin, paths.storage, now),
    offsite:
      offsite.status === 'disabled'
        ? null
        : async () => {
            // Configuration à moitié remplie : une erreur visible plutôt qu'une sauvegarde locale silencieuse.
            if (offsite.status === 'incomplete') throw new BackupError('offsite_config_incomplete', { missing: offsite.missing });
            return syncOffsite(offsite.config, paths.root, now);
          },
  };
}

let releaseLock: (() => void) | null = null;
let stopping = false;
let wake: (() => void) | null = null;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    stopping = true;
    // Passage interrompu : verrou retiré tout de suite, les fichiers partiels sont ignorés puis nettoyés au suivant.
    if (releaseLock) {
      releaseLock();
      logWarn('backup.interrupted', { signal });
      process.exit(143);
    }
    wake?.();
  });
}

function sleepUntil(time: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, Math.max(0, time - Date.now()));
    wake = () => {
      clearTimeout(timer);
      resolve();
    };
  });
}

async function once(): Promise<boolean | 'locked'> {
  try {
    const result = await runBackup(
      { paths, steps: steps(), heartbeat: createHeartbeat(admin, BACKUP_HEARTBEAT_NAME) },
      (release) => (releaseLock = release)
    );
    return result.ok;
  } catch (err) {
    if (err instanceof BackupError && err.reason === 'locked') {
      logWarn('backup.skipped_locked', err.fields);
      return 'locked';
    }
    logError('backup.crashed', errorFields(err));
    return false;
  } finally {
    releaseLock = null;
  }
}

async function loop(): Promise<void> {
  const status = await readStatus(paths.status);
  let next = firstRunAt(Date.now(), hourUtc, status.lastSuccessAt ? Date.parse(status.lastSuccessAt) : null);
  let failures = 0;
  logInfo('backup.loop_started', { hourUtc, nextRunAt: new Date(next).toISOString(), offsite: offsite.status });
  while (!stopping) {
    await sleepUntil(next);
    if (stopping) break;
    const result = await once();
    if (result === 'locked') {
      next = Date.now() + LOCKED_RETRY_MS;
      continue;
    }
    failures = result ? 0 : failures + 1;
    next = nextRunAfter(Date.now(), hourUtc, result, failures);
    logInfo('backup.next_run', { nextRunAt: new Date(next).toISOString() });
  }
  logInfo('backup.loop_stopped', {});
}

function print(lines: string[]): void {
  process.stdout.write(`${lines.join('\n')}\n`);
}

const [mode = 'loop', ...args] = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

try {
  switch (mode) {
    case 'loop':
      await loop();
      break;
    case 'once': {
      const result = await once();
      print([result === true ? 'Sauvegarde réussie.' : result === 'locked' ? 'Une sauvegarde est déjà en cours.' : 'Sauvegarde en échec : voir backup.step_failed dans le journal du jour.']);
      process.exitCode = result === true ? 0 : 1;
      break;
    }
    case 'verify':
      print(formatInventory(await collectInventory(es, paths, offsite), Date.now()));
      break;
    case 'restore-es': {
      const snapshot = args.find((a) => !a.startsWith('--'));
      if (!snapshot) throw new BackupError('usage', { hint: 'restore-es <nom de l’instantané> [--replace]' });
      const restored = await restoreSnapshot(es, snapshot, flag('replace') ? 'replace' : 'copy');
      logInfo('backup.es_restored', { snapshot, mode: flag('replace') ? 'replace' : 'copy', indices: restored.indices.length });
      print(restored.indices.map((i) => `${i.name} : ${i.documents} segments`));
      break;
    }
    case 'restore-es-cleanup': {
      const deleted = await deleteRestoredCopies(es);
      print([deleted.length ? `Supprimés : ${deleted.join(', ')}` : 'Aucun index restored-* à supprimer.']);
      break;
    }
    case 'restore-storage': {
      const result = await restoreStorage(admin, paths.storage, { overwrite: flag('overwrite'), bucket: option('bucket') });
      logInfo('backup.storage_restored', result);
      print([`${result.buckets} compartiments, ${result.uploaded} fichiers envoyés, ${result.skipped} déjà présents, ${result.failed} en échec.`]);
      process.exitCode = result.failed ? 1 : 0;
      break;
    }
    case 'offsite-fetch': {
      if (offsite.status !== 'ok') throw new BackupError('offsite_not_configured', { status: offsite.status });
      const result = await fetchOffsite(offsite.config, paths.root);
      logInfo('backup.offsite_fetched', result);
      print(['Copie hors du VPS recopiée dans le dossier local.']);
      break;
    }
    default:
      print(USAGE);
      process.exitCode = 2;
  }
} catch (err) {
  logError('backup.command_failed', { mode, ...errorFields(err) });
  print([`Échec (${mode}) : ${JSON.stringify(errorFields(err))}`]);
  process.exitCode = 1;
}
// Les clients HTTP gardent des connexions ouvertes : sortie explicite une fois la commande finie.
process.exit(process.exitCode ?? 0);
