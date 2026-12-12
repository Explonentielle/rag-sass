import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import SubscribeButton from '@/components/SubscribeButton';
import ManageBillingButton from '@/components/ManageBillingButton';
import { Card, Badge } from '@/components/ui/Card';
import {
  PLAN_DOCUMENT_LIMITS,
  PLAN_FEATURES,
  PLAN_LABELS,
  PLAN_LIMITS,
  PLAN_ORDER,
  PLAN_PRICE_LABELS,
  PLAN_PRICES,
  PLAN_TAGLINES,
} from '@/lib/billing/plans';
import { logQueryError } from '@/lib/supabaseResult';
import type { OrgPlan } from '@/types/database';
import { Eyebrow } from '@/components/ui/Page';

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
  if (isCurrent) return <p className="text-xs font-medium text-slate-500">Votre palier actuel.</p>;
  if (plan === 'free') return <p className="text-xs text-slate-500">Inclus par défaut, sans carte bancaire.</p>;
  if (plan === 'metier') {
    return (
      <a
        href="https://wa.me/33744847992"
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
          questions sur de longs documents et l&apos;analyse de documents en consomment davantage. Prix HT, le
          changement de palier s&apos;applique immédiatement.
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {PLAN_ORDER.map((p) => {
          const limit = PLAN_LIMITS[p];
          const documentLimit = PLAN_DOCUMENT_LIMITS[p];
          const isCurrent = org.plan === p;
          return (
            <Card key={p} className={`flex flex-col gap-4 p-5 ${isCurrent ? 'ring-2 ring-brand-500' : ''}`}>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">{PLAN_LABELS[p]}</h2>
                  {isCurrent && <Badge tone="green">Actuel</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{PLAN_TAGLINES[p]}</p>
              </div>
              <div>
                <p className="text-2xl font-semibold text-slate-900">
                  {PLAN_PRICES[p]}
                  {p !== 'free' && p !== 'metier' && <span className="text-sm font-normal text-slate-500"> HT / mois</span>}
                </p>
                <p className="mt-1 text-sm font-medium text-slate-700">
                  {limit === null ? 'Crédits sur devis' : `${limit.toLocaleString('fr-FR')} crédits / mois`}
                </p>
                <p className="text-xs text-slate-500">
                  {documentLimit === null
                    ? 'Documents sans limite'
                    : `Jusqu'à ${documentLimit.toLocaleString('fr-FR')} documents`}
                </p>
              </div>
              <ul className="space-y-1.5 text-sm text-slate-600">
                {PLAN_FEATURES[p].map((f) => (
                  <li key={f} className="flex gap-2">
                    <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 flex-shrink-0 text-success-700" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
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
            </Card>
          );
        })}
      </div>

      <p className="text-xs text-slate-500">
        Au-delà du quota, choisissez dans les{' '}
        <Link href="/dashboard/settings" className="font-medium text-brand-700 hover:text-brand-800">
          paramètres de l&apos;organisation
        </Link>{' '}
        entre le blocage des réponses et le débit automatique des crédits supplémentaires (2 € HT les 100).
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
