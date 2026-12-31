'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Card, Input, Label } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { DeveloperDetails, InfoTip } from '@/components/ui/InfoTip';
import { Icon, ICONS } from '@/components/icons';
import { useOnClickOutside } from '@/lib/useOnClickOutside';
import { useConfirm } from '@/components/ui/ConfirmDialog';

// Connecteurs > Vos corpus dans vos assistants IA (docs/roadmap.md item 97,
// guide docs/mcp.md) : une clé par outil, qui ouvre des corpus en lecture, et
// au choix en ajout (item 99), modification et suppression (item 104).

interface ApiKey {
  id: string;
  name: string;
  key_prefix: string;
  chatbot_ids: string[] | null;
  can_write: boolean;
  can_update: boolean;
  can_delete: boolean;
  can_configure: boolean;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

interface Corpus {
  id: string;
  name: string;
}

type Right = 'canWrite' | 'canUpdate' | 'canDelete' | 'canConfigure';
type Rights = Record<Right, boolean>;

const NO_RIGHTS: Rights = { canWrite: false, canUpdate: false, canDelete: false, canConfigure: false };

const RIGHTS: { id: Right; label: string; hint: string }[] = [
  { id: 'canWrite', label: 'Ajout', hint: 'ajouter un document ou une page web (marqué « Ajouté via MCP ») et créer une action.' },
  {
    id: 'canUpdate',
    label: 'Modification',
    hint: 'remplacer le texte d’un document et terminer ou rouvrir une action.',
  },
  { id: 'canDelete', label: 'Suppression', hint: 'mettre un document à la corbeille, d’où vous pouvez le restaurer pendant 30 jours.' },
  {
    id: 'canConfigure',
    label: 'Configuration',
    hint: 'régler les consignes et les critères du catalogue, corpus publics compris.',
  },
];

type Client = 'claude-code' | 'cursor' | 'claude-desktop';

const CLIENT_LABELS: Record<Client, string> = {
  'claude-code': 'Claude Code',
  cursor: 'Cursor',
  'claude-desktop': 'Claude Desktop',
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

// Claude Desktop passe par le relais mcp-remote (README) : en-tête via une variable (espaces mal transmis sous Windows), --no-oauth sinon un 401 ouvre une connexion OAuth.
function setupSnippet(client: Client, endpoint: string, secret: string): { hint: string; code: string } {
  if (client === 'claude-code') {
    return {
      hint: 'Dans un terminal (avec --scope user, le serveur est disponible dans tous vos projets ; sans, seulement dans le dossier courant) :',
      code: `claude mcp add --scope user --transport http corpus-ai ${endpoint} --header "Authorization: Bearer ${secret}"`,
    };
  }
  if (client === 'cursor') {
    return {
      hint: 'Dans .cursor/mcp.json (un projet) ou ~/.cursor/mcp.json (tous les projets) :',
      code: JSON.stringify({ mcpServers: { 'corpus-ai': { url: endpoint, headers: { Authorization: `Bearer ${secret}` } } } }, null, 2),
    };
  }
  return {
    hint: 'Dans claude_desktop_config.json (Réglages > Développeur > Modifier la configuration), puis redémarrer Claude Desktop. Node.js 18 ou plus doit être installé :',
    code: JSON.stringify(
      {
        mcpServers: {
          'corpus-ai': {
            command: 'npx',
            args: ['mcp-remote', endpoint, '--header', 'Authorization:${AUTH_HEADER}', '--no-oauth'],
            env: { AUTH_HEADER: `Bearer ${secret}` },
          },
        },
      },
      null,
      2
    ),
  };
}

/** Menu déroulant à cases : tous les corpus (y compris les futurs), ou une sélection. */
function CorpusPicker({
  corpora,
  allCorpora,
  selected,
  onChange,
}: {
  corpora: Corpus[];
  allCorpora: boolean;
  selected: string[];
  onChange: (allCorpora: boolean, selected: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useOnClickOutside(ref, close);

  const summary = allCorpora
    ? 'Tous les corpus, y compris les futurs'
    : selected.length === 0
      ? 'Choisir des corpus'
      : corpora.filter((c) => selected.includes(c.id)).map((c) => c.name).join(', ');

  function toggle(id: string) {
    const next = selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id];
    onChange(false, next);
  }

  return (
    <div ref={ref} className="relative" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button
        type="button"
        id="mcp-key-corpora"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
      >
        <span className={`truncate ${!allCorpora && selected.length === 0 ? 'text-slate-500' : ''}`}>{summary}</span>
        <Icon className="h-4 w-4 flex-shrink-0 text-slate-500">{ICONS.chevronDown}</Icon>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1">
          <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-slate-900 hover:bg-slate-50">
            <input type="checkbox" checked={allCorpora} onChange={() => onChange(!allCorpora, [])} />
            <span>
              Tous les corpus <span className="text-slate-500">(y compris les futurs)</span>
            </span>
          </label>
          <div className="my-1 border-t border-slate-100" />
          {corpora.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
              <input type="checkbox" checked={!allCorpora && selected.includes(c.id)} onChange={() => toggle(c.id)} />
              <span className="truncate">{c.name}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export default function McpAccessKeys({ organizationId, corpora }: { organizationId: string; corpora: Corpus[] }) {
  const confirm = useConfirm();
  const [showRevoked, setShowRevoked] = useState(false);
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [name, setName] = useState('');
  const [allCorpora, setAllCorpora] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [rights, setRights] = useState<Rights>(NO_RIGHTS);
  const [creating, setCreating] = useState(false);
  const [busyKeyId, setBusyKeyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; secret: string } | null>(null);
  const [client, setClient] = useState<Client>('claude-code');
  const [copied, setCopied] = useState<'key' | 'snippet' | null>(null);
  const [origin, setOrigin] = useState('');

  const corpusName = new Map(corpora.map((c) => [c.id, c.name]));
  const endpoint = `${origin}/api/mcp`;
  const missingCorpora = !allCorpora && selected.length === 0;

  async function loadKeys() {
    const res = await fetch(`/api/organizations/${organizationId}/api-keys`);
    if (res.ok) setKeys((await res.json()).keys);
    else setKeys([]);
  }

  useEffect(() => {
    setOrigin(window.location.origin);
    loadKeys();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (missingCorpora) return;
    setCreating(true);
    setError(null);
    setCreated(null);
    setCopied(null);

    const res = await fetch(`/api/organizations/${organizationId}/api-keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, chatbotIds: allCorpora ? null : selected, ...rights }),
    });
    setCreating(false);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || 'La clé n’a pas pu être générée.');
      return;
    }
    setCreated({ name: body.key?.name ?? name, secret: body.secret });
    setName('');
    setSelected([]);
    setAllCorpora(true);
    setRights(NO_RIGHTS);
    loadKeys();
  }

  async function handleRevoke(key: ApiKey) {
    if (!(await confirm({ title: `Révoquer l’accès de « ${key.name} » ?`, message: 'L’outil qui utilise cette clé ne pourra plus lire vos corpus.', confirmLabel: 'Révoquer', tone: 'danger' }))) return;
    setBusyKeyId(key.id);
    setError(null);
    const res = await fetch(`/api/organizations/${organizationId}/api-keys/${key.id}`, { method: 'DELETE' });
    setBusyKeyId(null);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'La révocation a échoué.');
      return;
    }
    loadKeys();
  }

  async function copy(value: string, what: 'key' | 'snippet') {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
    } catch {
      setCopied(null);
    }
  }

  const snippet = created ? setupSnippet(client, endpoint, created.secret) : null;

  // Les clés actives d'abord, les plus récentes en tête ; les révoquées, sans effet, restent repliées.
  const sortedKeys = [...(keys ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const activeKeys = sortedKeys.filter((k) => !k.revoked_at);
  const revokedKeys = sortedKeys.filter((k) => k.revoked_at);
  const renderKey = (k: ApiKey) => (
        <div key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 text-sm">
          <div className="min-w-0 space-y-0.5">
            <p className="flex min-w-0 items-center gap-2 font-medium text-slate-900">
              <span className="truncate">{k.name}</span>
              <span className="font-mono text-xs font-normal text-slate-500">{k.key_prefix}…</span>
              {k.can_write && <Badge tone="amber">Ajout</Badge>}
              {k.can_update && <Badge tone="amber">Modification</Badge>}
              {k.can_delete && <Badge tone="amber">Suppression</Badge>}
              {k.can_configure && <Badge tone="amber">Configuration</Badge>}
              {!k.can_write && !k.can_update && !k.can_delete && !k.can_configure && <Badge tone="neutral">Lecture seule</Badge>}
            </p>
            <p className="text-xs text-slate-500">
              {k.chatbot_ids === null
                ? 'Tous les corpus'
                : k.chatbot_ids.map((id) => corpusName.get(id) ?? 'corpus supprimé').join(', ')}
              {' · '}créée le {formatDate(k.created_at)}
              {' · '}
              {k.last_used_at ? `utilisée le ${formatDate(k.last_used_at)}` : 'jamais utilisée'}
            </p>
          </div>
          {k.revoked_at ? (
            <Badge tone="neutral">Révoquée le {formatDate(k.revoked_at)}</Badge>
          ) : (
            <button
              type="button"
              disabled={busyKeyId === k.id}
              onClick={() => handleRevoke(k)}
              className="min-h-9 rounded-lg px-3 text-sm font-medium text-danger-600 hover:bg-danger-50 disabled:opacity-50"
            >
              Révoquer l’accès
            </button>
          )}
        </div>
  );

  return (
    <Card className="divide-y divide-slate-200">
      {created && snippet && (
        <div className="space-y-3 bg-success-50 px-6 py-4 text-sm">
          <p className="font-medium text-success-800">
            Clé de « {created.name} » générée. Copiez-la maintenant : elle ne sera plus jamais affichée.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-900">{created.secret}</code>
            <Button type="button" size="sm" variant="secondary" onClick={() => copy(created.secret, 'key')}>
              {copied === 'key' ? 'Copiée' : 'Copier la clé'}
            </Button>
          </div>

          <div className="space-y-2 text-xs text-slate-600">
            <p className="font-medium text-slate-700">Brancher l’outil :</p>
            <div role="tablist" className="flex flex-wrap gap-1">
              {(Object.keys(CLIENT_LABELS) as Client[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={client === c}
                  onClick={() => {
                    setClient(c);
                    setCopied(null);
                  }}
                  className={`rounded-full px-3 py-1 font-medium ${
                    client === c ? 'bg-white text-slate-900' : 'text-slate-600 hover:bg-white/60'
                  }`}
                >
                  {CLIENT_LABELS[c]}
                </button>
              ))}
            </div>
            <p>{snippet.hint}</p>
            <pre className="overflow-x-auto rounded-lg bg-white px-3 py-2 font-mono text-slate-900">{snippet.code}</pre>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <DeveloperDetails>
                <p>
                  Autre outil (n8n…) : adresse <code className="font-mono text-slate-900">{endpoint}</code>, en-tête{' '}
                  <code className="font-mono text-slate-900">Authorization: Bearer &lt;clé&gt;</code>.
                </p>
              </DeveloperDetails>
              <Button type="button" size="sm" variant="secondary" onClick={() => copy(snippet.code, 'snippet')}>
                {copied === 'snippet' ? 'Copié' : 'Copier'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {keys === null && <div className="px-6 py-4 text-sm text-slate-500">Chargement...</div>}
      {keys?.length === 0 && <div className="px-6 py-4 text-sm text-slate-500">Aucun outil branché pour l’instant.</div>}
      {keys && keys.length > 0 && activeKeys.length === 0 && <div className="px-6 py-4 text-sm text-slate-500">Aucune clé active.</div>}
      {activeKeys.map(renderKey)}
      {revokedKeys.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowRevoked((v) => !v)}
            aria-expanded={showRevoked}
            aria-controls="mcp-revoked-keys"
            className="flex min-h-11 w-full items-center gap-2 px-6 text-left text-sm font-semibold text-brand-700 hover:bg-slate-50"
          >
            <svg viewBox="0 0 24 24" className={`h-4 w-4 transition-transform ${showRevoked ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden>
              <path d="m9 6 6 6-6 6" />
            </svg>
            {showRevoked ? 'Masquer' : 'Voir'} {revokedKeys.length > 1 ? `les ${revokedKeys.length} clés révoquées` : 'la clé révoquée'}
          </button>
          {showRevoked && (
            <div id="mcp-revoked-keys" className="divide-y divide-slate-200 border-t border-slate-200 bg-slate-50">
              {revokedKeys.map(renderKey)}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleCreate} className="space-y-4 px-6 py-4">
        <p className="text-sm font-medium text-slate-900">Brancher un outil</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="mcp-key-name">Nom de l’outil</Label>
            <Input
              id="mcp-key-name"
              required
              maxLength={80}
              placeholder="Par exemple : Claude Desktop de Marie"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="mcp-key-corpora">Corpus accessibles</Label>
            <CorpusPicker
              corpora={corpora}
              allCorpora={allCorpora}
              selected={selected}
              onChange={(all, ids) => {
                setAllCorpora(all);
                setSelected(ids);
              }}
            />
          </div>
        </div>
        <fieldset className="space-y-2 text-sm text-slate-700">
          <legend className="mb-1 font-medium">
            Ce que l’outil a le droit de faire
            <InfoTip label="Ce que l’outil a le droit de faire">
              Dans le doute, laissez seulement la lecture : l’outil pourra chercher et lire, sans rien changer. Vous pourrez créer une
              autre clé plus tard avec plus de droits.
            </InfoTip>
          </legend>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5" checked disabled />
            <span>
              Lecture <span className="text-slate-500">: chercher et lire les documents, toujours inclus.</span>
            </span>
          </label>
          {RIGHTS.map((r) => (
            <label key={r.id} className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={rights[r.id]}
                onChange={(e) => setRights({ ...rights, [r.id]: e.target.checked })}
              />
              <span>
                {r.label} <span className="text-slate-500">: {r.hint}</span>
              </span>
            </label>
          ))}
          <p className="text-xs text-slate-500">
            Ajout, modification et suppression s’appliquent à tous les corpus ouverts, publics compris (sauf une analyse de
            documents) : sur un corpus public, le widget répond aussitôt avec le contenu modifié.
          </p>
        </fieldset>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {missingCorpora && <p className="text-xs text-slate-500">Choisissez au moins un corpus.</p>}
          {error && <p className="text-sm text-danger-600">{error}</p>}
          <Button type="submit" size="sm" disabled={creating || missingCorpora} className="whitespace-nowrap">
            {creating ? 'Génération...' : 'Générer la clé'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
