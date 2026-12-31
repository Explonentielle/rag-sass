import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, OrgPlan, OrgOverageMode, UsageKind } from '@/types/database';
import {
  PLAN_DAILY_PUBLIC_LIMITS,
  PLAN_LABELS,
  PLAN_LIMITS,
  PLAN_TRANSCRIPTION_MINUTES,
  VISITOR_DAILY_QUESTION_LIMIT,
} from '@/lib/billing/plans';
import { creditsForDictation, creditsForTokens, reachedThresholds, type CreditedAction } from '@/lib/billing/credits';
import { LIVE_DICTATION_SETTLE_MINUTES, VISITOR_DAILY_DICTATION_LIMIT, settledDictationSeconds } from '@/lib/chat/dictationRules';
import type { UsageTotals } from '@/lib/ai/usageMeter';
import { getAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { logError, logWarn } from '@/lib/logger';

/**
 * Consommation et quotas (docs/roadmap.md items 17, 36 et 81). Le quota se
 * compte en crédits, enregistrés action par action dans usage_events.
 * Serveur uniquement (journal sur disque, clé de service) : les constantes de
 * paliers restent dans lib/billing/plans.ts, importable côté navigateur.
 */

function startOfCurrentMonthUtc(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

function startOfTodayUtc(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

/** Date-only (YYYY-MM-DD) form of the same month boundary, for matching
 * `overage_charges.period_start` (a `date` column) — shared by the
 * reconciliation cron and the dashboard's overage display so both agree
 * on the exact same value. */
export function startOfCurrentMonthDate(): string {
  return startOfCurrentMonthUtc().slice(0, 10);
}

export interface MonthlyUsage {
  credits: number;
  transcriptionMinutes: number;
}

async function usageSince(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  since: string
): Promise<{ credits: number; transcriptionSeconds: number }> {
  const { data, error } = await supabase.rpc('org_usage_totals', {
    p_organization_id: organizationId,
    p_since: since,
  });
  if (error) {
    logError('usage.totals_failed', { organizationId, error: error.message });
    return { credits: 0, transcriptionSeconds: 0 };
  }
  const row = data?.[0];
  return { credits: Number(row?.credits ?? 0), transcriptionSeconds: Number(row?.transcription_seconds ?? 0) };
}

/** Crédits et minutes de transcription consommés ce mois-ci par l'organisation. */
export async function getMonthlyUsage(
  supabase: SupabaseClient<Database>,
  organizationId: string
): Promise<MonthlyUsage> {
  const totals = await usageSince(supabase, organizationId, startOfCurrentMonthUtc());
  return { credits: totals.credits, transcriptionMinutes: Math.ceil(totals.transcriptionSeconds / 60) };
}

/**
 * Real enforcement hook — reused by both chat routes. `block`: refuse once
 * the plan's included credits are used (`null` limit, i.e. Métier, is never
 * blocked). `auto_bill`: never blocked here, the overage is billed after the
 * fact by app/api/cron/charge-overage/route.ts.
 */
export async function checkQuota(
  supabase: SupabaseClient<Database>,
  params: { organizationId: string; plan: OrgPlan; overageMode: OrgOverageMode }
): Promise<{ blocked: boolean; creditsThisMonth: number }> {
  const { organizationId, plan, overageMode } = params;
  const { credits } = await getMonthlyUsage(supabase, organizationId);
  const limit = PLAN_LIMITS[plan];
  const blocked = overageMode === 'block' && limit !== null && credits >= limit;
  return { blocked, creditsThisMonth: credits };
}

export type PublicLimitResult = { allowed: true } | { allowed: false; reason: 'visitor_daily' | 'org_daily' };

/**
 * Limites du widget public, stockées en base (contrairement à
 * lib/chat/rateLimit.ts, en mémoire, qui ne protège qu'une instance) : questions
 * par visiteur et par jour, et plafond quotidien de crédits du palier gratuit.
 */
export async function checkPublicLimits(params: {
  organizationId: string;
  chatbotId: string;
  visitorId: string | null;
  plan: OrgPlan;
}): Promise<PublicLimitResult> {
  const admin = getAdminClient();
  const since = startOfTodayUtc();

  if (params.visitorId) {
    const { count, error } = await admin
      .from('usage_events')
      .select('id', { count: 'exact', head: true })
      .eq('chatbot_id', params.chatbotId)
      .eq('visitor_id', params.visitorId)
      .eq('kind', 'question')
      .gte('created_at', since);
    if (error) logWarn('usage.visitor_limit_failed', { chatbotId: params.chatbotId, error: error.message });
    else if ((count ?? 0) >= VISITOR_DAILY_QUESTION_LIMIT) return { allowed: false, reason: 'visitor_daily' };
  }

  const dailyLimit = PLAN_DAILY_PUBLIC_LIMITS[params.plan];
  if (dailyLimit !== null) {
    const { data, error } = await admin
      .from('usage_events')
      .select('credits')
      .eq('organization_id', params.organizationId)
      .not('visitor_id', 'is', null)
      .gte('created_at', since);
    if (error) logWarn('usage.org_daily_limit_failed', { organizationId: params.organizationId, error: error.message });
    else if ((data ?? []).reduce((sum, r) => sum + r.credits, 0) >= dailyLimit) {
      return { allowed: false, reason: 'org_daily' };
    }
  }

  return { allowed: true };
}

/** Le visiteur a-t-il encore droit à une dictée aujourd'hui sur cet assistant (roadmap V2 P6.10) ? */
export async function visitorCanDictate(params: { chatbotId: string; visitorId: string }): Promise<boolean> {
  const { count, error } = await getAdminClient()
    .from('usage_events')
    .select('id', { count: 'exact', head: true })
    .eq('chatbot_id', params.chatbotId)
    .eq('visitor_id', params.visitorId)
    .eq('kind', 'dictation')
    .gte('created_at', startOfTodayUtc());
  if (error) {
    logWarn('usage.visitor_dictation_limit_failed', { chatbotId: params.chatbotId, error: error.message });
    return true;
  }
  return (count ?? 0) < VISITOR_DAILY_DICTATION_LIMIT;
}

/** Minutes de transcription encore disponibles ce mois-ci (null = sans plafond). */
export async function remainingTranscriptionMinutes(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  plan: OrgPlan
): Promise<number | null> {
  const included = PLAN_TRANSCRIPTION_MINUTES[plan];
  if (included === null) return null;
  const { transcriptionMinutes } = await getMonthlyUsage(supabase, organizationId);
  return Math.max(0, included - transcriptionMinutes);
}

/**
 * Enregistre la consommation d'une action terminée, puis prévient les
 * administrateurs si elle fait franchir 80 % ou 100 % du quota. Ne lève
 * jamais : un échec de comptage ne doit pas casser l'action elle-même.
 */
export async function recordUsageEvent(params: {
  organizationId: string;
  chatbotId: string | null;
  kind: UsageKind;
  usage: UsageTotals | null;
  visitorId?: string | null;
}): Promise<void> {
  const usage = params.usage ?? { inputTokens: 0, outputTokens: 0, audioSeconds: 0, cachedInputTokens: 0, cacheWriteTokens: 0 };
  const credits =
    params.kind === 'question' || params.kind === 'document' || params.kind === 'tasks'
      ? creditsForTokens(usage.inputTokens, usage.outputTokens, params.kind as CreditedAction)
      : params.kind === 'dictation'
        ? creditsForDictation(usage.audioSeconds)
        : 0;
  if (credits === 0 && usage.audioSeconds === 0 && usage.inputTokens === 0) return;

  try {
    const admin = getAdminClient();
    const before = credits > 0 ? (await usageSince(admin, params.organizationId, startOfCurrentMonthUtc())).credits : 0;

    const { error } = await admin.from('usage_events').insert({
      organization_id: params.organizationId,
      chatbot_id: params.chatbotId,
      kind: params.kind,
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      audio_seconds: usage.audioSeconds,
      credits,
      visitor_id: params.visitorId ?? null,
    });
    if (error) throw new Error(error.message);

    if (credits > 0) await sendUsageAlerts(params.organizationId, before + credits);
  } catch (err) {
    logError('usage.record_failed', {
      organizationId: params.organizationId,
      kind: params.kind,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Dictée en direct (roadmap V2 P6.14) : l'audio va du navigateur à OpenAI, la durée maximale est décomptée d'avance puis soldée.
export async function startLiveDictation(params: {
  organizationId: string;
  chatbotId: string | null;
  visitorId?: string | null;
  maxSeconds: number;
}): Promise<string | null> {
  const credits = creditsForDictation(params.maxSeconds);
  try {
    const admin = getAdminClient();
    const before = (await usageSince(admin, params.organizationId, startOfCurrentMonthUtc())).credits;
    const { data, error } = await admin
      .from('usage_events')
      .insert({
        organization_id: params.organizationId,
        chatbot_id: params.chatbotId,
        kind: 'dictation',
        audio_seconds: params.maxSeconds,
        credits,
        visitor_id: params.visitorId ?? null,
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'identifiant absent');
    await sendUsageAlerts(params.organizationId, before + credits);
    return data.id;
  } catch (err) {
    logError('usage.live_dictation_start_failed', {
      organizationId: params.organizationId,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

// Ramène une dictée en direct à sa durée réelle : une seule fois, peu après l'ouverture, même organisation, assistant et visiteur.
export async function settleLiveDictation(params: {
  eventId: unknown;
  organizationId: string;
  chatbotId: string | null;
  visitorId?: string | null;
  maxSeconds: number;
  seconds: unknown;
}): Promise<boolean> {
  if (typeof params.eventId !== 'string' || !UUID_PATTERN.test(params.eventId)) return false;
  const seconds = settledDictationSeconds(params.seconds, params.maxSeconds);
  if (seconds === params.maxSeconds) return true;

  const since = new Date(Date.now() - LIVE_DICTATION_SETTLE_MINUTES * 60_000).toISOString();
  let query = getAdminClient()
    .from('usage_events')
    .update({ audio_seconds: seconds, credits: creditsForDictation(seconds) })
    .eq('id', params.eventId)
    .eq('organization_id', params.organizationId)
    .eq('kind', 'dictation')
    .eq('audio_seconds', params.maxSeconds)
    .gte('created_at', since);
  query = params.chatbotId ? query.eq('chatbot_id', params.chatbotId) : query.is('chatbot_id', null);
  query = params.visitorId ? query.eq('visitor_id', params.visitorId) : query.is('visitor_id', null);
  const { data, error } = await query.select('id');
  if (error) {
    logWarn('usage.live_dictation_settle_failed', { organizationId: params.organizationId, error: error.message });
    return false;
  }
  return (data?.length ?? 0) > 0;
}

async function sendUsageAlerts(organizationId: string, used: number): Promise<void> {
  const admin = getAdminClient();
  const { data: org } = await admin
    .from('organizations')
    .select('name, plan, overage_mode')
    .eq('id', organizationId)
    .single();
  if (!org) return;
  // Inférence de postgrest-js incomplète sur ce select : on annote.
  const plan: OrgPlan = org.plan;
  const limit = PLAN_LIMITS[plan];
  const thresholds = reachedThresholds(used, limit);
  if (thresholds.length === 0 || limit === null) return;

  const periodStart = startOfCurrentMonthDate();
  for (const threshold of thresholds) {
    // La clé primaire garantit un seul email par seuil et par mois, même si
    // deux requêtes atteignent le seuil en même temps ; la ligne est retirée
    // si aucun email ne part, pour retenter à la consommation suivante.
    const { error } = await admin
      .from('usage_alerts')
      .insert({ organization_id: organizationId, period_start: periodStart, threshold });
    if (error) continue;

    const { data: admins } = await admin
      .from('users_organizations')
      .select('user_id')
      .eq('organization_id', organizationId)
      .in('role', ['owner', 'admin']);
    const blocking = org.overage_mode === 'block';
    const subject =
      threshold === 100
        ? `Quota de crédits atteint pour ${org.name}`
        : `80 % de vos crédits utilisés ce mois-ci (${org.name})`;
    const body =
      threshold === 100
        ? `Votre organisation a utilisé les ${limit} crédits inclus dans le palier ${PLAN_LABELS[plan]} ce mois-ci.\n\n${
            blocking
              ? plan === 'free'
                ? "Vos corpus ne répondent plus jusqu'au début du mois prochain. Pour les réactiver, passez à un palier payant depuis la page Abonnement."
                : "Vos corpus ne répondent plus jusqu'au début du mois prochain. Pour les réactiver, passez au palier supérieur ou activez le débit automatique des dépassements dans les paramètres de l'organisation."
              : 'Le débit automatique est activé : les crédits supplémentaires seront facturés par tranche de 100.'
          }`
        : `Votre organisation a utilisé 80 % des ${limit} crédits inclus dans le palier ${PLAN_LABELS[plan]} ce mois-ci.\n\nSuivez votre consommation dans les paramètres de l'organisation, et changez de palier si besoin avant d'atteindre la limite.`;

    let sent = 0;
    for (const { user_id } of admins ?? []) {
      const { data } = await admin.auth.admin.getUserById(user_id);
      const email = data.user?.email;
      if (!email) continue;
      await sendEmail({ to: email, subject, body })
        .then(() => sent++)
        .catch((err) =>
          logWarn('usage.alert_send_failed', { organizationId, error: err instanceof Error ? err.message : String(err) })
        );
    }
    if (sent === 0) {
      await admin
        .from('usage_alerts')
        .delete()
        .eq('organization_id', organizationId)
        .eq('period_start', periodStart)
        .eq('threshold', threshold);
    }
  }
}
