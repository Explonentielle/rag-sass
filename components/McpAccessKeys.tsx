'use client';

import { useEffect, useState } from 'react';
import { Badge, Card, Input, Label } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

// Paramètres > Accès MCP (docs/roadmap.md item 97, guide docs/mcp.md) : clés
// d'API qui ouvrent les corpus, en lecture seule, aux outils IA du client.

interface ApiKey {
  id: string;
  name: string;
  key_prefix: string;
  chatbot_ids: string[] | null;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

interface Corpus {
  id: string;
  name: string;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

export default function McpAccessKeys({ organizationId, corpora }: { organizationId: string; corpora: Corpus[] }) {
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [name, setName] = useState('');
  const [allCorpora, setAllCorpora] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [busyKeyId, setBusyKeyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');

  const corpusName = new Map(corpora.map((c) => [c.id, c.name]));
  const endpoint = `${origin}/api/mcp`;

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
    setCreating(true);
    setError(null);
    setSecret(null);
    setCopied(false);

    const res = await fetch(`/api/organizations/${organizationId}/api-keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, chatbotIds: allCorpora ? null : selected }),
    });
    setCreating(false);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || 'Erreur lors de la création de la clé.');
      return;
    }
    setSecret(body.secret);
    setName('');
    setSelected([]);
    setAllCorpora(true);
    loadKeys();
  }

  async function handleRevoke(key: ApiKey) {
    if (!confirm(`Révoquer la clé « ${key.name} » ? Les outils qui l’utilisent perdront l’accès immédiatement.`)) return;
    setBusyKeyId(key.id);
    setError(null);
    const res = await fetch(`/api/organizations/${organizationId}/api-keys/${key.id}`, { method: 'DELETE' });
    setBusyKeyId(null);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Erreur lors de la révocation.');
      return;
    }
    loadKeys();
  }

  async function copySecret() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Card className="divide-y divide-slate-100">
      {secret && (
        <div className="space-y-3 bg-emerald-50 px-6 py-4 text-sm">
          <p className="font-medium text-emerald-800">
            Clé créée. Copiez-la maintenant : elle ne sera plus jamais affichée.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-900">{secret}</code>
            <Button type="button" size="sm" variant="secondary" onClick={copySecret}>
              {copied ? 'Copiée' : 'Copier'}
            </Button>
          </div>
          <div className="space-y-2 text-xs text-slate-600">
            <p>
              Adresse du serveur : <code className="font-mono text-slate-900">{endpoint}</code>, avec l’en-tête{' '}
              <code className="font-mono text-slate-900">Authorization: Bearer &lt;clé&gt;</code>.
            </p>
            <p>Claude Code :</p>
            <pre className="overflow-x-auto rounded-lg bg-white px-3 py-2 font-mono text-slate-900">
              {`claude mcp add --transport http corpus-ai ${endpoint} --header "Authorization: Bearer ${secret}"`}
            </pre>
            <p>Cursor (fichier mcp.json) :</p>
            <pre className="overflow-x-auto rounded-lg bg-white px-3 py-2 font-mono text-slate-900">
              {JSON.stringify({ mcpServers: { 'corpus-ai': { url: endpoint, headers: { Authorization: `Bearer ${secret}` } } } }, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {keys === null && <div className="px-6 py-4 text-sm text-slate-400">Chargement...</div>}
      {keys?.length === 0 && <div className="px-6 py-4 text-sm text-slate-500">Aucune clé pour l’instant.</div>}
      {keys?.map((k) => (
        <div key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 text-sm">
          <div className="min-w-0 space-y-0.5">
            <p className="truncate font-medium text-slate-900">
              {k.name} <span className="font-mono text-xs font-normal text-slate-400">{k.key_prefix}…</span>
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
              className="text-xs font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
            >
              Révoquer
            </button>
          )}
        </div>
      ))}

      <form onSubmit={handleCreate} className="space-y-3 px-6 py-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <Label htmlFor="mcp-key-name">Nouvelle clé</Label>
            <Input
              id="mcp-key-name"
              required
              maxLength={80}
              placeholder="Nom de l’outil, par exemple « Claude Desktop »"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={creating || (!allCorpora && selected.length === 0)}
            className="flex-shrink-0 whitespace-nowrap"
          >
            {creating ? 'Création...' : '+ Créer la clé'}
          </Button>
        </div>
        <fieldset className="space-y-2 text-sm text-slate-700">
          <legend className="sr-only">Corpus ouverts à la clé</legend>
          <label className="flex items-center gap-2">
            <input type="radio" checked={allCorpora} onChange={() => setAllCorpora(true)} />
            Tous les corpus, y compris ceux créés plus tard
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={!allCorpora} onChange={() => setAllCorpora(false)} disabled={corpora.length === 0} />
            Seulement certains corpus
          </label>
          {!allCorpora && (
            <div className="ml-6 grid gap-1 sm:grid-cols-2">
              {corpora.map((c) => (
                <label key={c.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selected.includes(c.id)}
                    onChange={(e) =>
                      setSelected((prev) => (e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)))
                    }
                  />
                  <span className="truncate">{c.name}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </Card>
  );
}
