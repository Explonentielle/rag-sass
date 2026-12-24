// Travailleur des imports en masse (docs/roadmap.md item 105), sur le VPS
// et non sur Vercel : ni limite de taille de requête ni limite de durée. Prend
// la plus ancienne tâche en file (fonction claim_import_job, migration 0050),
// la traite, recommence ; attend quelques secondes quand la file est vide.
// Lancé par le service `worker` de docker-compose.prod.yml, ou en local :
// `npx tsx scripts/import-worker.mts` (lit alors .env).
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

if (!process.env.SUPABASE_SERVICE_ROLE_KEY && existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf-8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z_]+)=(.*)$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
  }
}

const { runCatalogImport } = await import('../lib/catalog/runCatalogImport');
const { runFacetsJob } = await import('../lib/catalog/facetsJob');
const { logError, logInfo } = await import('../lib/logger');
const { runSiteImport } = await import('../lib/documents/runSiteImport');
const { SITE_IMPORTS_HEARTBEAT } = await import('../lib/documents/siteImports');
const { startHeartbeat, WORKER_HEARTBEAT_NAME } = await import('../lib/monitoring/heartbeat');

const IDLE_MS = 5_000;
const ERROR_BACKOFF_MS = 30_000;
// Fonction claim_site_import absente avant la migration 0077 : on redemande de temps en temps, sans redémarrage.
const SITE_MIGRATION_RETRY_MS = 5 * 60_000;

const admin = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    // Une tâche en cours se termine ; interrompue de force, elle sera reprise
    // au bout de 10 minutes sans signe de vie, sans doublon (empreintes).
    stopping = true;
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

logInfo('import_worker.started', {});
// Signe de vie lu par /api/health (roadmap V2 P6.16), écrit à part de la boucle : une longue tâche ne l'interrompt pas.
const stopHeartbeat = startHeartbeat(admin, WORKER_HEARTBEAT_NAME);

// Imports de pages web, à côté des catalogues : un site de 500 pages ne bloque pas un catalogue, ni l'inverse (roadmap V2 P5.8).
async function siteImportsLoop() {
  let stopSiteHeartbeat: (() => void) | null = null;
  let warned = false;
  const pause = async (ms: number) => {
    for (let waited = 0; waited < ms && !stopping; waited += IDLE_MS) await sleep(IDLE_MS);
  };
  while (!stopping) {
    const { data, error } = await admin.rpc('claim_site_import');
    if (error) {
      const missing = error.code === 'PGRST202';
      if (!warned) logInfo('site_imports.unavailable', { missingFunction: missing, error: error.message });
      warned = true;
      await pause(missing ? SITE_MIGRATION_RETRY_MS : ERROR_BACKOFF_MS);
      continue;
    }
    warned = false;
    // Battement propre à cette file : l'app ne lui confie un import que s'il est récent.
    stopSiteHeartbeat ??= startHeartbeat(admin, SITE_IMPORTS_HEARTBEAT);
    const siteImport = data?.[0];
    if (siteImport) await runSiteImport(admin, siteImport);
    else await sleep(IDLE_MS);
  }
  stopSiteHeartbeat?.();
}
const siteImports = siteImportsLoop().catch((err) =>
  logError('site_imports.loop_failed', { error: err instanceof Error ? err.message : String(err) })
);

while (!stopping) {
  const { data, error } = await admin.rpc('claim_import_job');
  if (error) {
    logError('import_worker.claim_failed', { error: error.message });
    await sleep(ERROR_BACKOFF_MS);
    continue;
  }
  const job = data?.[0];
  if (!job) {
    await sleep(IDLE_MS);
    continue;
  }
  logInfo('import_worker.claimed', { jobId: job.id, kind: job.kind, organizationId: job.organization_id, chatbotId: job.chatbot_id });
  // Recalcul des critères d'un gros catalogue (migration 0068), sinon import d'un fichier.
  if (job.kind === 'facets') await runFacetsJob(admin, job);
  else await runCatalogImport(admin, job);
}
await siteImports;
stopHeartbeat();
logInfo('import_worker.stopped', {});
