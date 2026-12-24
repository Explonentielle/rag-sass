import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { chargeOverage } from '@/lib/billing/stripe';
import { logError, logInfo, logWarn } from '@/lib/logger';

// Réponse perdue ou panne de Stripe : le prélèvement a peut-être eu lieu.
const UNCERTAIN_ERRORS = ['StripeConnectionError', 'StripeAPIError'];

/**
 * Prélève des tranches de dépassement. La ligne est écrite dans overage_charges avant le prélèvement, puis passée en
 * « failed » si Stripe refuse : une panne au milieu fait au pire oublier un prélèvement, jamais le faire deux fois.
 */
export async function chargeOverageBlocks(
  admin: SupabaseClient<Database>,
  stripe: Stripe,
  params: { organizationId: string; customerId: string; subscriptionId: string | null; periodStart: string; blocks: number; amountCents: number }
): Promise<'charged' | 'failed'> {
  const { organizationId, blocks, amountCents } = params;
  const { data: charge, error } = await admin
    .from('overage_charges')
    .insert({ organization_id: organizationId, period_start: params.periodStart, blocks_charged: blocks, amount_cents: amountCents, status: 'succeeded' })
    .select('id')
    .single();
  if (error || !charge) {
    logError('cron.charge_overage_ledger_failed', { organizationId, error: error?.message });
    return 'failed';
  }

  try {
    const intent = await chargeOverage(stripe, {
      customerId: params.customerId,
      subscriptionId: params.subscriptionId,
      amountCents,
      idempotencyKey: `overage-${charge.id}`,
    });
    const { error: linkError } = await admin.from('overage_charges').update({ stripe_payment_intent_id: intent.id }).eq('id', charge.id);
    if (linkError) logWarn('cron.charge_overage_link_failed', { organizationId, chargeId: charge.id, error: linkError.message });
    logInfo('cron.charge_overage_succeeded', { organizationId, blocksToCharge: blocks, amountCents });
    return 'charged';
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (UNCERTAIN_ERRORS.includes((err as { type?: string } | null)?.type ?? '')) {
      logError('cron.charge_overage_uncertain', { organizationId, chargeId: charge.id, error: message });
      return 'failed';
    }
    const { error: markError } = await admin.from('overage_charges').update({ status: 'failed' }).eq('id', charge.id);
    if (markError) logError('cron.charge_overage_mark_failed', { organizationId, chargeId: charge.id, error: markError.message });
    logWarn('cron.charge_overage_failed', { organizationId, error: message });
    return 'failed';
  }
}
