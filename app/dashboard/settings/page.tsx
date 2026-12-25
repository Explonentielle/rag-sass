import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg, getSessionUser } from '@/lib/org';
import OrgSettingsForm from '@/components/OrgSettingsForm';
import OrgBrandForm from '@/components/OrgBrandForm';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { orgBrandOf } from '@/lib/chat/orgBrand';
import SupportAccessToggle from '@/components/SupportAccessToggle';
import { isPlatformAdmin } from '@/lib/admin/platformAdmin';
import ChangePasswordForm from '@/components/ChangePasswordForm';
import ChangeEmailForm from '@/components/ChangeEmailForm';
import TwoFactorSettings from '@/components/TwoFactorSettings';
import { hasSecondFactor } from '@/lib/auth/secondFactor';
import TeamMembers from '@/components/TeamMembers';
import DeleteOrgSection from '@/components/DeleteOrgSection';
import UsageGauge from '@/components/UsageGauge';
import { Badge, Card } from '@/components/ui/Card';
import PageSections from '@/components/PageSections';
import { OVERAGE_MODE_LABELS, PLAN_FEATURES, PLAN_LABELS, PLAN_MEMBER_LIMITS } from '@/lib/billing/plans';
import { getMonthlyUsage } from '@/lib/billing/usage';
import { getStorageUsedBytes } from '@/lib/billing/storage';
import { Eyebrow, SectionHeading } from '@/components/ui/Page';

const ROLE_LABELS: Record<string, string> = {
  owner: 'Propriétaire',
  admin: 'Administrateur',
  member: 'Membre',
};

function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <SectionHeading title={title} description={description} />
  );
}

export default async function SettingsPage() {
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: billing },
    usage,
    storageUsed,
  ] = await Promise.all([
    getSessionUser().then((user) => ({ data: { user } })),
    // Not part of CurrentOrg (lib/org.ts) on purpose: these billing fields
    // are only needed on this page.
    // Toutes les colonnes : support_access peut ne pas encore exister (migration 0074).
    supabase.from('organizations').select('*').eq('id', org.id).single(),
    getMonthlyUsage(supabase, org.id),
    // Espace occupé par les originaux des documents (item 100), calculé en base.
    getStorageUsedBytes(supabase, org.id),
  ]);

  const canManage = org.role === 'owner' || org.role === 'admin';
  const memberLimit = PLAN_MEMBER_LIMITS[org.plan];
  // Section montrée une fois la migration 0079 appliquée.
  const showBrand = canManage && !!billing && 'brand_name' in billing;
  const brand = orgBrandOf(billing);

  const pageSections = [
    { id: 'organisation', label: 'Organisation' },
    ...(showBrand ? [{ id: 'marque', label: 'Votre marque' }] : []),
    { id: 'membres', label: 'Membres' },
    { id: 'compte', label: 'Mon compte' },
    ...(org.role === 'owner' ? [{ id: 'danger', label: 'Supprimer l’organisation' }] : []),
  ];

  // Sans droits de gestion, la carte Organisation est courte : la carte du
  // palier passe dessous, pour ne pas laisser de trou face à la jauge.
  const planCard = (
    <Card className="p-5">
      <p className="text-sm font-medium text-slate-900">Inclus dans le palier {PLAN_LABELS[org.plan]}</p>
      <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
        {PLAN_FEATURES[org.plan].map((f) => (
          <li key={f} className="flex gap-2">
            <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 flex-shrink-0 text-success-700" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m5 12 5 5 9-10" />
            </svg>
            {f}
          </li>
        ))}
      </ul>
      <Link
        href="/dashboard/plan"
        className="mt-4 inline-block text-sm font-medium text-brand-700 hover:text-brand-800"
      >
        Comparer les paliers et gérer l&apos;abonnement →
      </Link>
    </Card>
  );

  return (
    <div className="space-y-10">
      <PageSections sections={pageSections} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>Organisation</Eyebrow>
          <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.1] tracking-[-0.035em] text-slate-900 sm:text-[2.5rem]">Paramètres</h1>
          <p className="mt-1 text-sm text-slate-500">
            {org.name} · palier {PLAN_LABELS[org.plan]} · vous êtes {ROLE_LABELS[org.role].toLowerCase()}
          </p>
        </div>
      </div>

      <section id="organisation" className="scroll-mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionTitle title="Organisation" description="Nom affiché, et ce qui se passe quand les crédits sont épuisés." />
          {canManage ? (
            <Card className="p-6">
              <OrgSettingsForm
                orgId={org.id}
                initialName={org.name}
                initialOverageMode={billing?.overage_mode ?? 'block'}
                hasStripeCustomer={Boolean(billing?.stripe_customer_id)}
              />
            </Card>
          ) : (
            <Card className="divide-y divide-slate-100 text-sm">
              <div className="flex items-center justify-between gap-3 px-6 py-4">
                <span className="text-slate-500">Nom</span>
                <span className="min-w-0 truncate font-medium text-slate-900">{org.name}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-6 py-4">
                <span className="text-slate-500">Crédits épuisés</span>
                <span className="font-medium text-slate-900">{OVERAGE_MODE_LABELS[billing?.overage_mode === 'auto_bill' ? 'auto_bill' : 'block']}</span>
              </div>
              <p className="px-6 py-3 text-xs text-slate-500">Modifiable par les propriétaires et administrateurs.</p>
            </Card>
          )}
          <SupportAccessToggle orgId={org.id} initialValue={billing?.support_access === true} canManage={canManage} />
          {isPlatformAdmin(user?.id) && (
            <p className="text-sm">
              <Link href="/dashboard/admin" prefetch={false} className="font-medium text-brand-700 hover:text-brand-800">
                Administration de la plateforme →
              </Link>
            </p>
          )}
          {!canManage && planCard}
        </div>

        <div className="space-y-4">
          <SectionTitle title="Abonnement" description="Consommation du mois en cours." />
          <UsageGauge
            plan={org.plan}
            credits={usage.credits}
            transcriptionMinutes={usage.transcriptionMinutes}
            overageMode={billing?.overage_mode ?? 'block'}
            storageBytes={storageUsed}
          />
          {canManage && planCard}
        </div>
      </section>

      {showBrand && (
        <section id="marque" className="scroll-mt-6 space-y-4">
          <SectionTitle
            title="Votre marque"
            description="Réglée une fois, reprise par tous vos corpus. Un corpus qui a son propre logo, nom ou couleur le garde."
          />
          <Card className="max-w-2xl p-6">
            <OrgBrandForm
              orgId={org.id}
              initialName={brand.name}
              initialColor={brand.color}
              initialLogoUrl={getLogoPublicUrl(supabase, brand.logoPath)}
            />
          </Card>
        </section>
      )}

      <section id="membres" className="scroll-mt-6 space-y-4">
        <SectionTitle
          title="Membres"
          description={
            memberLimit === null
              ? 'Invitez votre équipe : chaque membre accède aux corpus et aux actions de l’organisation.'
              : `Votre palier permet ${memberLimit} membre${memberLimit > 1 ? 's' : ''}. Passez à un palier supérieur pour en inviter davantage.`
          }
        />
        {user && <TeamMembers organizationId={org.id} currentUserId={user.id} currentUserRole={org.role} />}
      </section>

      <section id="compte" className="scroll-mt-6 space-y-4">
        <SectionTitle title="Mon compte" description="Vos identifiants de connexion, propres à vous." />
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between gap-3 px-5 py-4">
              <span className="flex-shrink-0 text-slate-500">Email</span>
              <span className="min-w-0 truncate font-medium text-slate-900">{user?.email}</span>
            </div>
            <div className="flex items-center justify-between px-5 py-4">
              <span className="text-slate-500">Rôle</span>
              <Badge tone="blue">{ROLE_LABELS[org.role]}</Badge>
            </div>
          </Card>
          <Card className="p-5">
            <p className="mb-3 text-sm font-medium text-slate-900">Changer d&apos;email</p>
            {user?.email && <ChangeEmailForm currentEmail={user.email} />}
          </Card>
          <Card className="p-5">
            <p className="mb-3 text-sm font-medium text-slate-900">Changer de mot de passe</p>
            <ChangePasswordForm />
          </Card>
          <Card className="p-5 lg:col-span-3">
            <TwoFactorSettings initialEnabled={hasSecondFactor(user)} />
          </Card>
        </div>
      </section>

      {org.role === 'owner' && (
        <section id="danger" className="scroll-mt-6 space-y-4">
          <SectionTitle title="Supprimer l’organisation" />
          <DeleteOrgSection orgId={org.id} orgName={org.name} />
        </section>
      )}
    </div>
  );
}
