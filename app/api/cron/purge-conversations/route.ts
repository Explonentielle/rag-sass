import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { purgeExpiredConversations, purgeOldLeadCards, purgeOldProductStats, purgeOldUsage } from '@/lib/retentionPurge';
import { purgeExpiredDocumentTrash } from '@/lib/documents/documentTrash';
import { purgeMcpJournal } from '@/lib/mcp/writeJournal';
import { sweepOrphans } from '@/lib/maintenance/orphanSweep';
import { purgeImportFiles } from '@/lib/catalog/importFiles';
import { purgeAbandonedUploads } from '@/lib/documents/abandonedUploads';
import { purgeCustomDemos } from '@/lib/landing/customDemo';
import { runDailyHealthAlert } from '@/lib/monitoring/dailyHealthAlert';
import { logError } from '@/lib/logger';

// Without CRON_SECRET set, the auth check below never reads `request`
// (short-circuits on `expected &&`), so this handler has no dynamic-API
// usage Next.js can detect — it would otherwise get statically optimized
// and actually run once at *build* time (confirmed: logged
// `retention_purge.done` during `next build` before this was added),
// re-purging on every deploy instead of only on the real Vercel Cron
// schedule. Forcing dynamic is what the Vercel Cron Job actually needs.
export const dynamic = 'force-dynamic';

// Scheduled by vercel.json (daily) — docs/roadmap.md item 48. Vercel sends
// `Authorization: Bearer <CRON_SECRET>` automatically on cron-triggered
// requests when that env var is set on the project; checked here so this
// endpoint can't be triggered by anyone who finds the URL. No check (and no
// risk) if CRON_SECRET is unset, e.g. local dev — matches how RESEND_API_KEY
// and other optional-until-configured env vars behave elsewhere.
export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET;
  if (expected && request.headers.get('authorization') !== `Bearer ${expected}`) {
    return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 });
  }

  // Étapes indépendantes (audit du 2026-12-22) : l'échec de l'une n'empêche plus les suivantes.
  const admin = getAdminClient();
  const failures: string[] = [];
  const step = async <T,>(name: string, run: () => Promise<T>): Promise<T | null> => {
    try {
      return await run();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur inconnue.';
      logError('cron.purge_step_failed', { step: name, error: message });
      failures.push(`${name} : ${message}`);
      return null;
    }
  };
  // Filet quotidien de la surveillance (roadmap V2 P6.16) : email au fondateur si un service est en panne.
  const health = await step('surveillance', () => runDailyHealthAlert(admin));
  const conversations = await step('conversations', () => purgeExpiredConversations(admin));
  const documents = await step('corbeille', () => purgeExpiredDocumentTrash(admin));
  // Journal MCP (90 jours) et compteurs de débit (migrations 0066, 0068).
  await step('journal', () => purgeMcpJournal(admin));
  await step('consommation', () => purgeOldUsage(admin));
  await step('produits', () => purgeOldProductStats(admin));
  await step('fiches', () => purgeOldLeadCards(admin));
  // Fichiers des imports finis ou abandonnés (migration 0068).
  const importFiles = await step('imports', () => purgeImportFiles(admin));
  // Envois directs MCP (get_upload_url) jamais terminés par finish_upload.
  const uploads = await step('envois', () => purgeAbandonedUploads(admin));
  // Démos « Décrivez votre métier » de plus de 24 heures (roadmap V2 P2.5).
  const customDemos = await step('demos', () => purgeCustomDemos(admin));
  // Restes d'un corpus supprimé : fichiers stockés et segments de l'index orphelins.
  const orphans = await step('orphelins', () => sweepOrphans(admin));
  return NextResponse.json(
    {
      purged: conversations?.purged ?? null,
      trashedDocumentsPurged: documents?.purged ?? null,
      importFilesRemoved: importFiles?.removed ?? null,
      abandonedUploadsRemoved: uploads?.removed ?? null,
      customDemosRemoved: customDemos?.removed ?? null,
      orphans,
      healthOk: health?.ok ?? null,
      ...(failures.length > 0 && { errors: failures }),
    },
    { status: failures.length > 0 ? 500 : 200 }
  );
}
