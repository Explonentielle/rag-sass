import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import OrgSettingsForm from '@/components/OrgSettingsForm';
import ChangePasswordForm from '@/components/ChangePasswordForm';
import ChangeEmailForm from '@/components/ChangeEmailForm';
import TeamMembers from '@/components/TeamMembers';
import McpAccessKeys from '@/components/McpAccessKeys';
import DeleteOrgSection from '@/components/DeleteOrgSection';
import UsageGauge from '@/components/UsageGauge';
import { Badge, Card } from '@/components/ui/Card';
import PageSections from '@/components/PageSections';
import { MCP_ALLOWED_PLANS, OVERAGE_MODE_LABELS, PLAN_FEATURES, PLAN_LABELS, PLAN_MEMBER_LIMITS } from '@/lib/billing/plans';
import { getMonthlyUsage } from '@/lib/billing/usage';

const ROLE_LABELS: Record<string, string> = {
  owner: 'Propriétaire',
  admin: 'Administrateur',
  member: 'Membre',
};

function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
    </div>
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
    { data: corpora },
  ] = await Promise.all([
    supabase.auth.getUser(),
    // Not part of CurrentOrg (lib/org.ts) on purpose: these billing fields
    // are only needed on this page.
    supabase.from('organizations').select('overage_mode, stripe_customer_id').eq('id', org.id).single(),
    getMonthlyUsage(supabase, org.id),
    // Corpus proposés à la création d'une clé MCP (item 97).
    supabase.from('chatbots').select('id, name').eq('organization_id', org.id).order('name', { ascending: true }),
  ]);

  const canManage = org.role === 'owner' || org.role === 'admin';
  const memberLimit = PLAN_MEMBER_LIMITS[org.plan];

  const pageSections = [
    { id: 'organisation', label: 'Organisation' },
    { id: 'membres', label: 'Membres' },
    ...(canManage ? [{ id: 'mcp', label: 'Accès MCP' }] : []),
    { id: 'compte', label: 'Mon compte' },
    ...(org.role === 'owner' ? [{ id: 'danger', label: 'Zone de danger' }] : []),
  ];

  // Sans droits de gestion, la carte Organisation est courte : la carte du
  // palier passe dessous, pour ne pas laisser de trou face à la jauge.
  const planCard = (
    <Card className="p-5">
      <p className="text-sm font-medium text-slate-900">Inclus dans le palier {PLAN_LABELS[org.plan]}</p>
      <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
        {PLAN_FEATURES[org.plan].map((f) => (
          <li key={f} className="flex gap-2">
            <span className="text-brand-600" aria-hidden>
              ✓
            </span>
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
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Paramètres</h1>
          <p className="mt-1 text-sm text-slate-500">
            {org.name} · palier {PLAN_LABELS[org.plan]} · vous êtes {ROLE_LABELS[org.role].toLowerCase()}
          </p>
        </div>
      </div>

      <section id="organisation" className="scroll-mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionTitle title="Organisation" description="Nom affiché et comportement au-delà du quota mensuel." />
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
                <span className="text-slate-500">Au-delà du quota</span>
                <span className="font-medium text-slate-900">{OVERAGE_MODE_LABELS[billing?.overage_mode === 'auto_bill' ? 'auto_bill' : 'block']}</span>
              </div>
              <p className="px-6 py-3 text-xs text-slate-500">Modifiable par les propriétaires et administrateurs.</p>
            </Card>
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
          />
          {canManage && planCard}
        </div>
      </section>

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

      {canManage && (
        <section id="mcp" className="scroll-mt-6 space-y-4">
          <SectionTitle
            title="Accès MCP"
            description="Clés d’API qui ouvrent vos corpus, en lecture seule, à vos outils IA (Claude, Cursor, n8n…). Chaque recherche consomme des crédits comme une question."
          />
          {MCP_ALLOWED_PLANS.includes(org.plan) ? (
            <McpAccessKeys organizationId={org.id} corpora={corpora ?? []} />
          ) : (
            <Card className="px-6 py-4 text-sm text-slate-600">
              L’accès MCP est inclus à partir du palier Solo.{' '}
              <Link href="/dashboard/plan" className="font-medium text-brand-700 hover:text-brand-800">
                Voir les paliers →
              </Link>
            </Card>
          )}
        </section>
      )}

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
        </div>
      </section>

      {org.role === 'owner' && (
        <section id="danger" className="scroll-mt-6 space-y-4">
          <SectionTitle title="Zone de danger" />
          <DeleteOrgSection orgId={org.id} orgName={org.name} />
        </section>
      )}
    </div>
  );
}
