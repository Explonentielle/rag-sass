import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import SubscribeButton from '@/components/SubscribeButton';
import ManageBillingButton from '@/components/ManageBillingButton';
import {
  PLAN_DOCUMENT_LIMITS,
  PLAN_FEATURES,
  PLAN_LABELS,
  PLAN_LIMITS,
  PLAN_ORDER,
  PLAN_PRICE_LABELS,
  PLAN_PRICES,
  PLAN_PRICE_FROM,
  PRICE_TAX_NOTE,
  CUSTOM_QUOTE_LABEL,
  PLAN_TAGLINES,
  OVERAGE_PRICE,
  SETUP_FEE,
  SETUP_FEE_BODY,
  SETUP_FEE_TITLE,
  INDEXING_NOTE,
} from '@/lib/billing/plans';
import { logQueryError } from '@/lib/supabaseResult';
import type { OrgPlan } from '@/types/database';
import { Eyebrow } from '@/components/ui/Page';

const CONTACT_URL = 'https://wa.me/33744847992';

function PlanAction({
  plan,
  isCurrent,
  organizationId,
  hasStripeSubscription,
}: {
  plan: OrgPlan;
  isCurrent: boolean;
  organizationId: string;
  hasStripeSubscription: boolean;
}) {
  if (isCurrent) return <p className="text-xs font-medium text-night-300">Votre palier actuel.</p>;
  if (plan === 'free') return <p className="text-xs text-slate-500">Inclus par défaut, sans carte bancaire.</p>;
  if (plan === 'metier') {
    return (
      <a
        href={CONTACT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm font-medium text-brand-700 hover:text-brand-800"
      >
        Nous contacter →
      </a>
    );
  }
  if (hasStripeSubscription) {
    return <p className="text-xs text-slate-500">Changez de palier depuis « Gérer mon abonnement » ci-dessous.</p>;
  }
  return <SubscribeButton organizationId={organizationId} plan={plan} label={`Souscrire · ${PLAN_PRICE_LABELS[plan]}`} />;
}

export default async function PlanPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ checkout?: string }> }) {
  const searchParams = await searchParamsPromise;
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = await createClient();
  const { data: billingData, error: billingError } = await supabase
    .from('organizations')
    .select('stripe_subscription_id')
    .eq('id', org.id)
    .single();
  const billing = logQueryError('plan_page.billing_failed', { orgId: org.id }, billingData, billingError);
  const hasStripeSubscription = Boolean(billing?.stripe_subscription_id);

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <Eyebrow>Paramètres</Eyebrow>
        <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.1] tracking-[-0.035em] text-slate-900 sm:text-[2.5rem]">Abonnement</h1>
        <p className="mt-1 text-sm text-slate-500">
          Chaque palier inclut un nombre de crédits par mois. 1 crédit couvre environ 2,5 questions courantes ; les
          questions sur de longs documents et l&apos;analyse de documents en consomment davantage. Le
          changement de palier s&apos;applique immédiatement. {PRICE_TAX_NOTE}.
        </p>
      </div>

      {searchParams.checkout === 'success' && (
        <div className="rounded-lg border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-800">
          Abonnement activé. Il peut falloir quelques secondes pour qu&apos;il apparaisse ci-dessous.
        </div>
      )}
      {searchParams.checkout === 'cancelled' && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          Paiement annulé, aucun changement n&apos;a été fait.
        </div>
      )}

      <div className="grid gap-3 pt-3 sm:grid-cols-2 xl:grid-cols-5">
        {PLAN_ORDER.map((p) => {
          const limit = PLAN_LIMITS[p];
          const documentLimit = PLAN_DOCUMENT_LIMITS[p];
          const isCurrent = org.plan === p;
          const paid = p !== 'free';
          return (
            <div
              key={p}
              className={`relative flex flex-col gap-4 rounded-2xl border p-5 ${
                isCurrent ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
              }`}
            >
              {isCurrent && (
                <span className="absolute -top-3 left-5 rounded-full bg-signal-400 px-2.5 py-0.5 font-mono text-[11px] font-medium tracking-[0.06em] text-night-950">
                  VOTRE PALIER
                </span>
              )}
              <div>
                <h2 className="font-display text-lg font-extrabold tracking-[-0.02em]">{PLAN_LABELS[p]}</h2>
                <p className={`mt-0.5 text-sm ${isCurrent ? 'text-night-300' : 'text-slate-500'}`}>{PLAN_TAGLINES[p]}</p>
              </div>
              <div>
                <p className="font-display text-3xl font-extrabold tracking-[-0.03em]">
                  {PLAN_PRICE_FROM.includes(p) && (
                    <span className={`text-xs font-semibold tracking-normal ${isCurrent ? 'text-night-300' : 'text-slate-500'}`}>Dès </span>
                  )}
                  {PLAN_PRICES[p]}
                  {paid && (
                    <span className={`text-xs font-semibold tracking-normal ${isCurrent ? 'text-night-300' : 'text-slate-500'}`}> / mois</span>
                  )}
                </p>
                <p className={`mt-1 text-sm font-semibold ${isCurrent ? 'text-night-100' : 'text-slate-700'}`}>
                  {limit === null ? CUSTOM_QUOTE_LABEL : `${limit.toLocaleString('fr-FR')} crédits / mois`}
                </p>
                <p className={`text-xs ${isCurrent ? 'text-night-300' : 'text-slate-500'}`}>
                  {documentLimit === null
                    ? 'Documents sans limite'
                    : `Jusqu'à ${documentLimit.toLocaleString('fr-FR')} documents`}
                </p>
              </div>
              <ul className={`space-y-1.5 text-sm ${isCurrent ? 'text-night-100' : 'text-slate-600'}`}>
                {PLAN_FEATURES[p].map((f) => (
                  <li key={f} className="flex gap-2">
                    <svg viewBox="0 0 24 24" className={`mt-0.5 h-4 w-4 flex-shrink-0 ${isCurrent ? 'text-signal-400' : 'text-success-700'}`} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="m5 12 5 5 9-10" />
                    </svg>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-1">
                <PlanAction
                  plan={p}
                  isCurrent={isCurrent}
                  organizationId={org.id}
                  hasStripeSubscription={hasStripeSubscription}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl">
          <h2 className="font-display text-lg font-extrabold tracking-[-0.02em] text-slate-900">
            {SETUP_FEE_TITLE} · {SETUP_FEE}
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">{SETUP_FEE_BODY}</p>
        </div>
        <a href={CONTACT_URL} target="_blank" rel="noopener noreferrer" className="flex-shrink-0 text-sm font-medium text-brand-700 hover:text-brand-800">
          Nous contacter →
        </a>
      </div>

      <p className="text-xs text-slate-500">{INDEXING_NOTE}</p>
      <p className="text-xs text-slate-500">
        Au-delà du quota, choisissez dans les{' '}
        <Link href="/dashboard/settings" className="font-medium text-brand-700 hover:text-brand-800">
          paramètres de l&apos;organisation
        </Link>{' '}
        entre le blocage des réponses et le débit automatique des crédits supplémentaires ({OVERAGE_PRICE} les 100).
      </p>

      {hasStripeSubscription && (
        <div className="flex flex-wrap items-center gap-3">
          <ManageBillingButton organizationId={org.id} />
          <p className="text-xs text-slate-500">
            Changez de palier, de moyen de paiement ou résiliez depuis le portail sécurisé Stripe.
          </p>
        </div>
      )}
    </div>
  );
}
