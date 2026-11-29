import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { Card } from '@/components/ui/Card';
import ConnectorInterestButton from '@/components/ConnectorInterestButton';
import ConnectionControls from '@/components/ConnectionControls';
import { CONNECTORS, CONNECTOR_STATUS_LABELS, type ConnectorDef, type ConnectorStatus } from '@/lib/connectors';
import { CONNECTORS_ALLOWED_PLANS } from '@/lib/plans';
import { getProviderConfig, isConnectionProvider, providerLabel } from '@/lib/oauthProviders';
import { hasCalendarScope, listConnections } from '@/lib/connections';
import { logQueryError } from '@/lib/supabaseResult';
import type { ConnectionProvider } from '@/types/database';

const STATUS_STYLES: Record<ConnectorStatus, string> = {
  available: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  beta: 'border-brand-200 bg-brand-50 text-brand-700',
  development: 'border-amber-200 bg-amber-50 text-amber-700',
  planned: 'border-slate-200 bg-slate-50 text-slate-600',
};

const NOTICES: Record<string, { tone: 'ok' | 'error'; text: (label: string) => string }> = {
  connecte: { tone: 'ok', text: (l) => `Compte ${l} connecté.` },
  annule: { tone: 'error', text: (l) => `Connexion annulée sur l’écran de ${l}.` },
  interdit: { tone: 'error', text: () => 'Seuls les administrateurs peuvent connecter un compte, à partir du palier Solo.' },
  indisponible: { tone: 'error', text: (l) => `La connexion à ${l} n'est pas encore activée sur cette installation.` },
  erreur: { tone: 'error', text: (l) => `La connexion à ${l} a échoué. Réessayez dans un instant.` },
};

function coversFeatures(def: ConnectorDef, provider: ConnectionProvider, scopes: string[]): boolean {
  if (!def.features?.includes('calendar')) return true;
  return hasCalendarScope(provider, scopes);
}

export default async function ConnectorsPage({
  searchParams,
}: {
  searchParams: { connexion?: string; fournisseur?: string };
}) {
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = createClient();
  const [connections, interestsResult] = await Promise.all([
    listConnections(supabase, org.id),
    supabase.from('connector_interests').select('connector').eq('organization_id', org.id),
  ]);
  const interests = new Set(
    (logQueryError('connectors_page.interests_failed', { orgId: org.id }, interestsResult.data, interestsResult.error) ?? []).map(
      (i) => i.connector
    )
  );
  const byProvider = new Map(connections.map((c) => [c.provider, c]));

  const planAllowed = CONNECTORS_ALLOWED_PLANS.includes(org.plan);
  const canManage = org.role !== 'member';
  const noticeDef = searchParams.connexion ? NOTICES[searchParams.connexion] : undefined;
  const noticeLabel = isConnectionProvider(searchParams.fournisseur) ? providerLabel(searchParams.fournisseur) : 'ce service';

  const groups: { title: string; items: ConnectorDef[] }[] = [
    { title: 'Disponibles', items: CONNECTORS.filter((c) => c.status === 'available' || c.status === 'beta') },
    { title: 'Prochainement', items: CONNECTORS.filter((c) => c.status === 'development' || c.status === 'planned') },
  ];

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Connecteurs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Branchez vos outils pour que vos corpus travaillent avec vos fichiers et votre agenda. Un compte connecté sert
          à toute l&apos;organisation ; vous choisissez ensuite, corpus par corpus, ce qu&apos;il utilise.
        </p>
      </div>

      {noticeDef && (
        <p
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            noticeDef.tone === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {noticeDef.text(noticeLabel)}
        </p>
      )}

      {!planAllowed && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Les connecteurs sont disponibles à partir du palier Solo.{' '}
          <Link href="/dashboard/plan" className="font-medium underline">
            Voir les paliers
          </Link>
        </p>
      )}

      {groups.map((group) => (
        <section key={group.title} className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">{group.title}</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {group.items.map((c) => {
              const connection = c.provider ? byProvider.get(c.provider) : undefined;
              const configured = c.provider ? getProviderConfig(c.provider) !== null : true;
              return (
                <Card key={c.id} className="flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{c.category}</p>
                      <h3 className="mt-0.5 font-semibold text-slate-900">{c.name}</h3>
                    </div>
                    <span className={`flex-shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[c.status]}`}>
                      {CONNECTOR_STATUS_LABELS[c.status]}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-500">{c.description}</p>
                  {c.usage && <p className="mt-1 text-xs text-slate-400">Où s&apos;en servir : {c.usage}</p>}

                  <div className="mt-auto pt-4">
                    {c.provider ? (
                      !planAllowed ? null : configured ? (
                        <ConnectionControls
                          provider={c.provider}
                          features={c.features ?? ['files']}
                          accountLabel={connection?.accountEmail ?? (connection ? providerLabel(c.provider) : null)}
                          hasFeature={!!connection && coversFeatures(c, c.provider, connection.scopes)}
                          canManage={canManage}
                        />
                      ) : (
                        <p className="text-xs text-slate-500">Activation en cours sur cette installation.</p>
                      )
                    ) : c.id === 'webhook' ? (
                      <Link href="/dashboard/chatbots?type=site" className="text-sm font-medium text-brand-700 hover:text-brand-800">
                        Régler dans un chatbot de site →
                      </Link>
                    ) : (
                      <ConnectorInterestButton connector={c.id} initialInterested={interests.has(c.id)} />
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
