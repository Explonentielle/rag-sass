import Stripe from 'stripe';
import type { OrgPlan } from '@/types/database';

let client: Stripe | null = null;

/**
 * Stripe client, lazy singleton — same pattern as getEsClient/getOpenAiClient.
 * Undefined STRIPE_SECRET_KEY throws on first use rather than silently
 * no-op'ing, same philosophy as lib/crypto.ts's getKey().
 */
export function getStripeClient(): Stripe {
  if (client) return client;

  const apiKey = process.env.STRIPE_SECRET_KEY;
  if (!apiKey) {
    throw new Error('STRIPE_SECRET_KEY manquante — voir docs/deployment.md.');
  }

  client = new Stripe(apiKey);
  return client;
}

/**
 * Maps a Stripe Price id to one of our plan labels (docs/roadmap.md item
 * 17) — env-var driven rather than hardcoded, so creating the actual
 * Stripe products/prices (dashboard-only, no code) is the only step left
 * once this is deployed: set STRIPE_PRICE_SOLO/PRO/PME/METIER and the mapping
 * just works. Returns null for a price that isn't one of ours (ignored by
 * the webhook rather than treated as an error — could be an unrelated
 * Stripe object in the same account).
 */
export function planForPriceId(priceId: string): OrgPlan | null {
  if (!priceId) return null;

  const entries: [string | undefined, OrgPlan][] = [
    [process.env.STRIPE_PRICE_SOLO, 'solo'],
    [process.env.STRIPE_PRICE_PRO, 'pro'],
    [process.env.STRIPE_PRICE_PME, 'pme'],
    [process.env.STRIPE_PRICE_METIER, 'metier'],
  ];
  // Skip unconfigured env vars rather than folding them into the mapping
  // as '' — an empty key would otherwise make a falsy/empty priceId match
  // whichever plan isn't set up yet, which is exactly the state during a
  // partial rollout (products created one plan at a time).
  const found = entries.find(([envValue]) => envValue && envValue === priceId);
  return found?.[1] ?? null;
}

/**
 * Off-session charge for a quota overage block (docs/roadmap.md items
 * 17/36, `overage_mode: 'auto_bill'`). Called only from the daily
 * reconciliation cron (app/api/cron/charge-overage/route.ts), never from
 * a request a user is actively waiting on.
 *
 * Payment method resolution: tries the subscription's own default first
 * (set when the org paid via a Stripe Payment Link in subscription
 * mode), falls back to the customer's first saved card. Which of the two
 * is actually populated after a Payment Link checkout isn't 100%
 * guaranteed by Stripe's docs — verify empirically in test mode before
 * relying on this in production.
 */
export async function chargeOverage(
  stripe: Stripe,
  params: { customerId: string; subscriptionId: string | null; amountCents: number; idempotencyKey?: string }
): Promise<Stripe.PaymentIntent> {
  const { customerId, subscriptionId, amountCents } = params;

  let paymentMethodId: string | null = null;
  if (subscriptionId) {
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    paymentMethodId =
      typeof subscription.default_payment_method === 'string'
        ? subscription.default_payment_method
        : (subscription.default_payment_method?.id ?? null);
  }
  if (!paymentMethodId) {
    const methods = await stripe.paymentMethods.list({ customer: customerId, type: 'card' });
    paymentMethodId = methods.data[0]?.id ?? null;
  }
  if (!paymentMethodId) {
    throw new Error(`Aucun moyen de paiement enregistré pour le client Stripe ${customerId}.`);
  }

  const intent: Stripe.PaymentIntentCreateParams = {
    customer: customerId,
    amount: amountCents,
    currency: 'eur',
    payment_method: paymentMethodId,
    off_session: true,
    confirm: true,
  };
  return params.idempotencyKey
    ? stripe.paymentIntents.create(intent, { idempotencyKey: params.idempotencyKey })
    : stripe.paymentIntents.create(intent);
}

/** Résilie tout de suite ; un abonnement déjà terminé ou inconnu de Stripe n'est pas une erreur. */
export async function cancelSubscription(stripe: Stripe, subscriptionId: string): Promise<void> {
  try {
    await stripe.subscriptions.cancel(subscriptionId);
  } catch (err) {
    if ((err as { code?: string } | null)?.code === 'resource_missing') return;
    throw err;
  }
}

/**
 * Self-service subscription checkout (docs/roadmap.md item 17) — the
 * in-app alternative to manually sharing a Stripe Payment Link with
 * ?client_reference_id appended. Produces the exact same
 * `checkout.session.completed` event the webhook already handles, so no
 * webhook change was needed to support this.
 */
export async function createCheckoutSession(
  stripe: Stripe,
  params: {
    priceId: string;
    organizationId: string;
    // Reuse the existing Stripe customer if this org already has one
    // (e.g. a past manual Payment Link payment) rather than letting
    // Checkout create a duplicate; otherwise prefill the signed-in user's
    // email so Stripe creates (and remembers) one for next time.
    customerId: string | null;
    customerEmail: string | null;
    successUrl: string;
    cancelUrl: string;
  }
): Promise<Stripe.Checkout.Session> {
  const { priceId, organizationId, customerId, customerEmail, successUrl, cancelUrl } = params;

  return stripe.checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: priceId, quantity: 1 }],
    client_reference_id: organizationId,
    success_url: successUrl,
    cancel_url: cancelUrl,
    ...(customerId ? { customer: customerId } : customerEmail ? { customer_email: customerEmail } : {}),
  });
}

/**
 * Stripe's hosted "Manage subscription" page for an org that already has
 * a paying customer — lets them switch plan, update their payment
 * method, or cancel, without us building any of that UI. Needs the
 * portal's default configuration set up once in the Stripe Dashboard
 * (Settings > Billing > Customer portal, test mode too) with "Update
 * subscription" enabled and the Solo/PME prices allowed as switch
 * targets — otherwise the portal only offers cancel/payment-method
 * update, not plan switching. See docs/deployment.md §4.
 */
export async function createBillingPortalSession(
  stripe: Stripe,
  params: { customerId: string; returnUrl: string }
): Promise<Stripe.BillingPortal.Session> {
  const { customerId, returnUrl } = params;
  return stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
  });
}
