import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { Badge, Card } from '@/components/ui/Card';
import ConnectorInterestButton from '@/components/ConnectorInterestButton';
import ConnectionControls from '@/components/ConnectionControls';
import McpAccessKeys from '@/components/McpAccessKeys';
import McpWriteJournal, { type McpJournalRow } from '@/components/McpWriteJournal';
import { CONNECTORS, CONNECTOR_STATUS_LABELS, type ConnectorDef, type ConnectorStatus } from '@/lib/connectors/connectors';
import { CONNECTORS_ALLOWED_PLANS, MCP_ALLOWED_PLANS } from '@/lib/billing/plans';
import { getProviderConfig, isConnectionProvider, providerLabel } from '@/lib/connectors/oauthProviders';
import { listConnections } from '@/lib/connectors/connections';
import { logQueryError } from '@/lib/supabaseResult';
import { Eyebrow } from '@/components/ui/Page';
import { InfoTip } from '@/components/ui/InfoTip';

const STATUS_STYLES: Record<ConnectorStatus, string> = {
  available: 'border-success-200 bg-success-50 text-success-700',
  beta: 'border-brand-200 bg-brand-50 text-brand-700',
  development: 'border-brass-200 bg-brass-50 text-brass-700',
  planned: 'border-slate-200 bg-slate-50 text-slate-600',
};

const NOTICES: Record<string, { tone: 'ok' | 'error'; text: (label: string) => string }> = {
  connecte: { tone: 'ok', text: (l) => `Compte ${l} connecté, avec les droits choisis.` },
  partiel: {
    tone: 'error',
    text: (l) => `Compte ${l} connecté, mais certains droits ont été décochés sur l’écran de ${l}. Vérifiez les droits ci-dessous.`,
  },
  'aucun-droit': { tone: 'error', text: () => 'Choisissez au moins un droit avant de connecter le compte.' },
  annule: { tone: 'error', text: (l) => `Connexion annulée sur l’écran de ${l}.` },
  interdit: { tone: 'error', text: () => 'Seuls les administrateurs peuvent connecter un compte, à partir du palier Solo.' },
  indisponible: { tone: 'error', text: (l) => `La connexion à ${l} n'est pas encore activée sur cette installation.` },
  erreur: { tone: 'error', text: (l) => `La connexion à ${l} a échoué. Réessayez dans un instant.` },
};

export default async function ConnectorsPage({ searchParams: searchParamsPromise }: {
  searchParams: Promise<{ connexion?: string; fournisseur?: string }>;
}) {
  const searchParams = await searchParamsPromise;
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = await createClient();
  const [connections, interestsResult, corporaResult] = await Promise.all([
    listConnections(supabase, org.id),
    supabase.from('connector_interests').select('connector').eq('organization_id', org.id),
    // Corpus proposés à la création d'une clé MCP (item 97).
    supabase.from('chatbots').select('id, name').eq('organization_id', org.id).order('name', { ascending: true }),
  ]);
  const corpora =
    logQueryError('connectors_page.corpora_failed', { orgId: org.id }, corporaResult.data, corporaResult.error) ?? [];
  const interests = new Set(
    (logQueryError('connectors_page.interests_failed', { orgId: org.id }, interestsResult.data, interestsResult.error) ?? []).map(
      (i) => i.connector
    )
  );
  const byProvider = new Map(connections.map((c) => [c.provider, c]));

  const planAllowed = CONNECTORS_ALLOWED_PLANS.includes(org.plan);
  const canManage = org.role !== 'member';
  const journal = canManage && MCP_ALLOWED_PLANS.includes(org.plan) ? await loadMcpJournal(supabase, org.id, corpora) : [];
  const noticeDef = searchParams.connexion ? NOTICES[searchParams.connexion] : undefined;
  const noticeLabel = isConnectionProvider(searchParams.fournisseur) ? providerLabel(searchParams.fournisseur) : 'ce service';

  // Un connecteur dont le compte fournisseur n'est pas réglé sur le serveur reste « Prochainement » : rien n'est promis avant.
  const ready = (c: ConnectorDef) => !c.provider || getProviderConfig(c.provider) !== null;
  const shownStatus = (c: ConnectorDef): ConnectorDef['status'] => (ready(c) ? c.status : 'planned');
  const groups: { title: string; items: ConnectorDef[] }[] = [
    { title: 'Disponibles', items: CONNECTORS.filter((c) => shownStatus(c) === 'available' || shownStatus(c) === 'beta') },
    { title: 'Prochainement', items: CONNECTORS.filter((c) => shownStatus(c) === 'development' || shownStatus(c) === 'planned') },
  ];

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <Eyebrow>Intégrations</Eyebrow>
        <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.1] tracking-[-0.035em] text-slate-900 sm:text-[2.5rem]">Connecteurs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Branchez vos outils pour que vos corpus travaillent avec vos fichiers et votre agenda. Pour chaque compte, vous
          choisissez ce qu&apos;il permet : importer, enregistrer, consulter l&apos;agenda ou y créer des rendez-vous. Un
          compte connecté sert à toute l&apos;organisation.
        </p>
      </div>

      {noticeDef && (
        <p
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            noticeDef.tone === 'ok' ? 'border-success-200 bg-success-50 text-success-800' : 'border-danger-200 bg-danger-50 text-danger-800'
          }`}
        >
          {noticeDef.text(noticeLabel)}
        </p>
      )}

      {!planAllowed && (
        <p className="rounded-lg border border-brass-200 bg-brass-50 px-4 py-3 text-sm text-brass-800">
          Les connecteurs sont disponibles à partir du palier Solo.{' '}
          <Link href="/dashboard/plan" className="font-medium underline">
            Voir les paliers
          </Link>
        </p>
      )}

      {groups.map((group) => (
        <section key={group.title} className="space-y-3">
          <h2 className="font-mono text-xs font-medium uppercase tracking-[0.1em] text-brand-700">{group.title}</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {group.items.map((c) => {
              const connection = c.provider ? byProvider.get(c.provider) : undefined;
              const configured = c.provider ? getProviderConfig(c.provider) !== null : true;
              return (
                <Card key={c.id} className="flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{c.category}</p>
                      <h3 className="mt-0.5 font-semibold text-slate-900">{c.name}</h3>
                    </div>
                    <span className={`flex-shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[shownStatus(c)]}`}>
                      {CONNECTOR_STATUS_LABELS[shownStatus(c)]}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-500">{c.description}</p>
                  {c.usage && <p className="mt-1 text-xs text-slate-500">Où s&apos;en servir : {c.usage}</p>}

                  <div className="mt-auto pt-4">
                    {c.provider ? (
                      !planAllowed ? null : configured ? (
                        <ConnectionControls
                          key={connection?.permissions.join(',') ?? 'none'}
                          provider={c.provider}
                          granted={connection?.permissions ?? []}
                          accountLabel={connection?.accountEmail ?? (connection ? providerLabel(c.provider) : null)}
                          canManage={canManage}
                        />
                      ) : (
                        <p className="text-xs text-slate-500">Bientôt disponible.</p>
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

      <section id="assistants-ia" className="scroll-mt-6 space-y-3">
        <div className="max-w-3xl">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-[-0.02em] text-slate-900">
            <span>
              Vos corpus dans vos assistants IA
              <InfoTip label="Vos corpus dans vos assistants IA">
                Pour ceux qui travaillent déjà avec Claude, Cursor ou n8n. Vous créez une clé, vous la collez dans l’outil, et il
                peut chercher dans vos documents. Le branchement s’appelle « MCP » dans ces outils. Rien à faire ici pour votre
                site ou votre widget.
              </InfoTip>
            </span>
            <Badge tone="neutral">Avancé</Badge>
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Interrogez vos documents depuis Claude, Cursor ou n8n. Chaque outil a sa propre clé, avec les droits que vous
            choisissez, à couper quand vous voulez. Une recherche coûte des crédits comme une question ; lire un document est
            gratuit.
          </p>
        </div>
        {!MCP_ALLOWED_PLANS.includes(org.plan) ? (
          <Card className="px-6 py-4 text-sm text-slate-600">
            Inclus à partir du palier Solo.{' '}
            <Link href="/dashboard/plan" className="font-medium text-brand-700 hover:text-brand-800">
              Voir les paliers →
            </Link>
          </Card>
        ) : canManage ? (
          <div className="space-y-8">
            <McpAccessKeys organizationId={org.id} corpora={corpora} />
            <McpWriteJournal rows={journal} />
          </div>
        ) : (
          <Card className="px-6 py-4 text-sm text-slate-600">
            Seuls les propriétaires et administrateurs de l&apos;organisation peuvent brancher un outil.
          </Card>
        )}
      </section>
    </div>
  );
}

// Journal des écritures MCP (migration 0066), lisible par les administrateurs (RLS) ; vide si la table manque encore.
async function loadMcpJournal(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  corpora: { id: string; name: string }[]
): Promise<McpJournalRow[]> {
  const [{ data: rows, error }, { data: keys }] = await Promise.all([
    supabase
      .from('mcp_writes')
      .select('id, tool, summary, created_at, chatbot_id, api_key_id, previous, restored_at')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(1000),
    supabase.from('api_keys').select('id, name').eq('organization_id', orgId),
  ]);
  if (error) logQueryError('connectors_page.journal_failed', { orgId }, null, error);
  const keyNames = new Map((keys ?? []).map((k) => [k.id, k.name]));
  const corpusNames = new Map(corpora.map((c) => [c.id, c.name]));
  return (rows ?? []).map((r) => ({
    id: r.id,
    tool: r.tool,
    summary: r.summary,
    createdAt: r.created_at,
    keyName: r.api_key_id ? keyNames.get(r.api_key_id) ?? null : null,
    corpusName: r.chatbot_id ? corpusNames.get(r.chatbot_id) ?? null : null,
    restorable: r.previous !== null && r.chatbot_id !== null,
    restoredAt: r.restored_at,
  }));
}
