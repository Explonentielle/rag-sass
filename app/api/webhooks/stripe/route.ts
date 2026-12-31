import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getStripeClient, planForPriceId } from '@/lib/billing/stripe';
import { getAdminClient } from '@/lib/supabase/admin';
import { logInfo, logWarn, logError } from '@/lib/logger';

/**
 * Stripe webhook (docs/roadmap.md item 17). Keeps `organizations.plan`
 * (and the stripe_* columns, migration 0011) in sync with whatever
 * happens on Stripe's side (a payment, a cancellation, a failed
 * renewal), regardless of how the subscription was created — a manually
 * shared Payment Link, or the in-app self-service Checkout
 * (createCheckoutSession, lib/billing/stripe.ts) both fire the same
 * `checkout.session.completed` event handled below, no branching needed.
 *
 * Needs the RAW request body (not JSON-parsed) for signature
 * verification — Next.js doesn't parse the body for us unless we call
 * .json()/.text() ourselves, so this is safe by default, but don't
 * refactor this to read req.json() first.
 */
const ENDED_STATUSES: Stripe.Subscription.Status[] = ['unpaid', 'canceled', 'incomplete_expired'];

export async function POST(request: Request) {
  const signature = request.headers.get('stripe-signature');
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature || !webhookSecret) {
    logError('stripe_webhook.not_configured', { hasSignature: !!signature });
    return NextResponse.json({ error: 'Webhook non configuré.' }, { status: 500 });
  }

  const body = await request.text();
  const stripe = getStripeClient();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (err) {
    logWarn('stripe_webhook.bad_signature', {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ error: 'Signature invalide.' }, { status: 400 });
  }

  const admin = getAdminClient();

  try {
    switch (event.type) {
      // Fired once when a Payment Link checkout completes. We rely on
      // ?client_reference_id=<organization_id> being appended to the
      // Payment Link URL (set up in the Stripe dashboard, see
      // docs/deployment.md) to know which org just paid — Stripe passes
      // that straight through to this field, no checkout code needed.
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const organizationId = session.client_reference_id;
        const customerId =
          typeof session.customer === 'string' ? session.customer : session.customer?.id;
        const subscriptionId =
          typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;

        if (!organizationId || !customerId) {
          logWarn('stripe_webhook.checkout_missing_reference', {
            hasOrganizationId: !!organizationId,
            hasCustomerId: !!customerId,
          });
          break;
        }

        let plan: ReturnType<typeof planForPriceId> = null;
        let status: Stripe.Subscription.Status | null = null;
        if (subscriptionId) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          status = subscription.status;
          const priceId = subscription.items.data[0]?.price.id;
          if (ENDED_STATUSES.includes(status)) plan = 'free';
          else if (priceId) plan = planForPriceId(priceId);
        }

        const { error } = await admin
          .from('organizations')
          .update({
            stripe_customer_id: customerId,
            stripe_subscription_id: subscriptionId ?? null,
            stripe_subscription_status: status,
            ...(plan ? { plan } : {}),
          })
          .eq('id', organizationId);

        if (error) {
          logError('stripe_webhook.checkout_update_failed', { organizationId, error: error.message });
          throw new Error(error.message);
        } else {
          logInfo('stripe_webhook.checkout_completed', { organizationId, plan });
        }
        break;
      }

      // Renewal, upgrade/downgrade, or a failed-payment status change.
      case 'customer.subscription.updated': {
        // État actuel plutôt que celui de l'événement : renvoyé en retard, il rouvrirait un abonnement terminé depuis.
        const subscription = await stripe.subscriptions.retrieve((event.data.object as Stripe.Subscription).id);
        const customerId =
          typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id;
        const priceId = subscription.items.data[0]?.price.id;
        // Abonnement abandonné après les relances (impayé, expiré) : plus rien ne
        // paie le palier. Pendant les relances (past_due), il reste actif.
        const ended = ENDED_STATUSES.includes(subscription.status);
        const plan = ended ? 'free' : priceId ? planForPriceId(priceId) : null;

        const { error } = await admin
          .from('organizations')
          .update({
            stripe_subscription_id: subscription.id,
            stripe_subscription_status: subscription.status,
            ...(plan ? { plan } : {}),
            ...(ended ? { overage_mode: 'block' as const } : {}),
          })
          .eq('stripe_customer_id', customerId);

        if (error) {
          logError('stripe_webhook.subscription_update_failed', { customerId, error: error.message });
          throw new Error(error.message);
        } else {
          logInfo('stripe_webhook.subscription_updated', { customerId, status: subscription.status, plan });
        }
        break;
      }

      // Subscription actually ends (not just a failed payment): back to the
      // free plan, a paid plan with nothing backing it would stay usable for free.
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId =
          typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id;

        const { error } = await admin
          .from('organizations')
          .update({
            stripe_subscription_id: null,
            stripe_subscription_status: 'canceled',
            plan: 'free',
            // Le palier Gratuit ne se facture pas : sans cela, le débit automatique continuait après la résiliation.
            overage_mode: 'block',
          })
          .eq('stripe_customer_id', customerId);

        if (error) {
          logError('stripe_webhook.subscription_delete_failed', { customerId, error: error.message });
          throw new Error(error.message);
        } else {
          logInfo('stripe_webhook.subscription_deleted', { customerId });
        }
        break;
      }

      default:
        // Plenty of other event types exist on the same Stripe account
        // (e.g. invoice.*) — ignored, not an error.
        break;
    }
  } catch (err) {
    logError('stripe_webhook.handler_failed', {
      eventType: event.type,
      error: err instanceof Error ? err.message : String(err),
    });
    // 500 : Stripe renvoie l'événement plus tard (jusqu'à 3 jours). Sans cela, une panne passagère de la base
    // laisserait un client payant sur l'ancien palier. Chaque cas réécrit les mêmes valeurs : le rejouer est sans effet.
    return NextResponse.json({ error: 'Traitement échoué, à renvoyer.' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
