import type { SupabaseClient } from '@supabase/supabase-js';
import { sendEmail } from '@/lib/email';
import { logError } from '@/lib/logger';
import { runHealthChecks, type CheckName } from '@/lib/monitoring/health';
import type { Database } from '@/types/database';

const CHECK_LABELS: Record<CheckName, string> = {
  supabase: 'Supabase (base de données)',
  elasticsearch: 'Elasticsearch (recherche, VPS)',
  ocr: 'service OCR (VPS)',
  worker: "travailleur d'import (VPS)",
  backup: 'sauvegarde quotidienne (VPS, plus de 26 heures sans réussite)',
};

/**
 * Filet quotidien de la surveillance (roadmap V2 P6.16), en plus du moniteur externe toutes les 5 minutes :
 * mêmes vérifications que /api/health, et un email au fondateur (PRODUCT_OWNER_EMAIL) seulement en cas de panne.
 */
export async function runDailyHealthAlert(
  admin: SupabaseClient<Database>,
  now: Date = new Date()
): Promise<{ ok: boolean; notified: boolean }> {
  const report = await runHealthChecks(admin, now.getTime());
  if (report.ok) return { ok: true, notified: false };

  const failing = (Object.keys(report.checks) as CheckName[]).filter((name) => report.checks[name] === 'ko');
  logError('health.daily_check_failed', { failing });
  const to = process.env.PRODUCT_OWNER_EMAIL;
  if (!to) {
    logError('health.daily_alert_no_recipient', {});
    return { ok: false, notified: false };
  }

  await sendEmail({
    to,
    subject: `Corpus.ai : ${failing.length > 1 ? 'services en panne' : 'service en panne'} (${failing.join(', ')})`,
    body: [
      `La vérification quotidienne de la production a échoué le ${now.toISOString().slice(0, 16).replace('T', ' à ')} (UTC).`,
      '',
      'Services en panne :',
      ...failing.map((name) => `- ${CHECK_LABELS[name]}`),
      '',
      "Quoi vérifier : docs/deployment.md, section « Surveillance » (docker ps sur le VPS, Caddy, journaux du travailleur dans ./logs).",
    ].join('\n'),
  });
  return { ok: false, notified: true };
}
