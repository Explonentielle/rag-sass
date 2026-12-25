import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { logWarn } from '@/lib/logger';

// Limite partagée du widget public (audit du 2026-12-22, migration 0068) : la
// limite par visiteur repose sur un identifiant que le navigateur fabrique, et
// celle par adresse IP était comptée en mémoire, séparément sur chaque instance
// du serveur. Un robot pouvait épuiser les crédits d'un client (et, en débit
// automatique, lui coûter de l'argent). Compteur en base, par adresse IP hachée.

export const PUBLIC_QUESTIONS_PER_MINUTE = 20;
/** Par adresse et par corpus : large pour un bureau derrière une même adresse, bloquant pour un robot. */
export const PUBLIC_QUESTIONS_PER_DAY = 200;

/** Empreinte d'une adresse IP, pour les compteurs et les journaux : jamais l'adresse en clair (RGPD). */
export function ipFingerprint(ip: string): string {
  return createHash('sha256').update(`corpus-ai:${ip}`).digest('hex').slice(0, 16);
}

/** Compteur partagé d'une clé ; null si la base ne répond pas : l'appelant choisit d'accepter ou de refuser. */
export async function sharedRateHit(
  admin: SupabaseClient<Database>,
  key: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; retryAfterSeconds?: number } | null> {
  try {
    const { data, error } = await admin.rpc('rate_hit', { p_key: key, p_limit: limit, p_window_seconds: windowSeconds });
    const row = Array.isArray(data) ? data[0] : null;
    if (!error && row) return { allowed: row.allowed, retryAfterSeconds: row.retry_after };
    if (error) logWarn('rate_limit.shared_failed', { error: error.message });
  } catch (err) {
    logWarn('rate_limit.shared_failed', { error: err instanceof Error ? err.message : String(err) });
  }
  return null;
}

async function hit(admin: SupabaseClient<Database>, key: string, limit: number, windowSeconds: number) {
  // Base injoignable : la limite en mémoire, déjà passée, reste la seule.
  return (await sharedRateHit(admin, key, limit, windowSeconds)) ?? { allowed: true };
}

/** Une question de plus depuis cette adresse sur ce corpus, à la minute et à la journée. */
export async function checkPublicQuestionRate(
  admin: SupabaseClient<Database>,
  chatbotId: string,
  ip: string
): Promise<{ allowed: boolean; retryAfterSeconds?: number; scope?: 'minute' | 'day' }> {
  const fingerprint = ipFingerprint(ip);
  const minute = await hit(admin, `public-question:m:${chatbotId}:${fingerprint}`, PUBLIC_QUESTIONS_PER_MINUTE, 60);
  if (!minute.allowed) return { allowed: false, retryAfterSeconds: minute.retryAfterSeconds, scope: 'minute' };
  const day = await hit(admin, `public-question:d:${chatbotId}:${fingerprint}`, PUBLIC_QUESTIONS_PER_DAY, 86_400);
  if (!day.allowed) return { allowed: false, retryAfterSeconds: day.retryAfterSeconds, scope: 'day' };
  return { allowed: true };
}
