import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { Card } from '@/components/ui/Card';
import ConnectorInterestButton from '@/components/ConnectorInterestButton';
import GoogleConnectionControls from '@/components/GoogleConnectionControls';
import { CONNECTORS, CONNECTOR_STATUS_LABELS, type ConnectorStatus } from '@/lib/connectors';
import { CONNECTORS_ALLOWED_PLANS } from '@/lib/plans';
import { getGoogleConfig } from '@/lib/googleOAuth';
import { logQueryError } from '@/lib/supabaseResult';

const STATUS_STYLES: Record<ConnectorStatus, string> = {
  available: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  beta: 'border-brand-200 bg-brand-50 text-brand-700',
  development: 'border-amber-200 bg-amber-50 text-amber-700',
  planned: 'border-slate-200 bg-slate-50 text-slate-600',
};

const GOOGLE_NOTICES: Record<string, { tone: 'ok' | 'error'; text: string }> = {
  connecte: { tone: 'ok', text: 'Compte Google connecté. Importez vos fichiers depuis l’onglet Connaissances d’un corpus.' },
  annule: { tone: 'error', text: 'Connexion annulée sur l’écran de Google.' },
  interdit: { tone: 'error', text: 'Seuls les administrateurs peuvent connecter un compte, à partir du palier Solo.' },
  indisponible: { tone: 'error', text: "La connexion à Google n'est pas encore activée sur cette installation." },
  erreur: { tone: 'error', text: 'La connexion à Google a échoué. Réessayez dans un instant.' },
};

export default async function ConnectorsPage({ searchParams }: { searchParams: { google?: string } }) {
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = createClient();
  const [connectionResult, interestsResult] = await Promise.all([
    supabase
      .from('connections')
      .select('account_email')
      .eq('organization_id', org.id)
      .eq('provider', 'google')
      .maybeSingle(),
    supabase.from('connector_interests').select('connector').eq('organization_id', org.id),
  ]);
  const connection = logQueryError(
    'connectors_page.connection_failed',
    { orgId: org.id },
    connectionResult.data,
    connectionResult.error
  );
  const interests = new Set(
    (logQueryError('connectors_page.interests_failed', { orgId: org.id }, interestsResult.data, interestsResult.error) ?? []).map(
      (i) => i.connector
    )
  );

  const planAllowed = CONNECTORS_ALLOWED_PLANS.includes(org.plan);
  const googleReady = getGoogleConfig() !== null;
  const notice = searchParams.google ? GOOGLE_NOTICES[searchParams.google] : undefined;

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Connecteurs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Branchez vos outils pour que vos corpus travaillent avec vos fichiers, votre agenda et vos messageries.
          Les connecteurs arrivent un par un : signalez ceux qui vous intéressent, ils passeront en priorité.
        </p>
      </div>

      {notice && (
        <p
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            notice.tone === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {notice.text}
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

      <div className="grid gap-4 md:grid-cols-2">
        {CONNECTORS.map((c) => (
          <Card key={c.id} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{c.category}</p>
                <h2 className="mt-0.5 font-semibold text-slate-900">{c.name}</h2>
              </div>
              <span className={`flex-shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[c.status]}`}>
                {CONNECTOR_STATUS_LABELS[c.status]}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-500">{c.description}</p>

            <div className="mt-auto pt-4">
              {c.id === 'google_drive' ? (
                !planAllowed ? null : googleReady ? (
                  <GoogleConnectionControls
                    accountEmail={connection?.account_email ?? null}
                    canManage={org.role !== 'member'}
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
        ))}
      </div>
    </div>
  );
}
