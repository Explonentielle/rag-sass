'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { describeFailedResponse } from '@/lib/userErrors';

interface Item {
  id: string;
  name: string;
  kind: 'folder' | 'file' | 'page';
  modifiedTime: string | null;
  importable: boolean;
}

interface ImportResult {
  name: string;
  ok: boolean;
  message?: string;
}

const MAX_SELECTION = 20;

// Import depuis OneDrive, Dropbox ou Notion : parcourir le compte connecté,
// cocher des fichiers ou des pages, les importer dans le corpus.
export default function RemoteImportButton({
  chatbotId,
  provider,
  source,
  label,
}: {
  chatbotId: string;
  provider: 'microsoft' | 'dropbox' | 'notion';
  source: 'onedrive' | 'dropbox' | 'notion';
  label: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<{ id: string | null; name: string }[]>([{ id: null, name: label }]);
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ImportResult[] | null>(null);

  const folderId = path[path.length - 1].id;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (submittedQuery) params.set('q', submittedQuery);
    else if (folderId) params.set('folder', folderId);
    fetch(`/api/connectors/${provider}/items?${params.toString()}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return (await res.json()) as { items: Item[] };
      })
      .then((body) => !cancelled && setItems(body.items))
      .catch((err: unknown) => !cancelled && setError(err instanceof Error ? err.message : 'Chargement impossible.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, provider, folderId, submittedQuery]);

  function toggle(item: Item) {
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(item.id)) next.delete(item.id);
      else if (next.size < MAX_SELECTION) next.set(item.id, item.name);
      return next;
    });
  }

  async function importSelected() {
    setImporting(true);
    setError(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}/connector-import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source, itemIds: Array.from(selected.keys()) }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      const body = (await res.json()) as { results: ImportResult[] };
      setResults(body.results);
      setSelected(new Map());
      setOpen(false);
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setImporting(false);
    }
  }

  const imported = results?.filter((r) => r.ok).length ?? 0;
  const failed = results?.filter((r) => !r.ok) ?? [];

  return (
    <div className="space-y-2">
      <Button type="button" variant="secondary" size="sm" onClick={() => { setOpen(true); setResults(null); }}>
        Importer depuis {label}
      </Button>
      {results && (
        <div className="text-sm">
          {imported > 0 && (
            <p className="text-success-700">
              {imported} élément{imported > 1 ? 's' : ''} importé{imported > 1 ? 's' : ''}, indexation en cours.
            </p>
          )}
          {failed.map((f) => (
            <p key={f.name} className="text-brass-700">
              {f.name} : {f.message}
            </p>
          ))}
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:items-center"
          onMouseDown={(e) => e.target === e.currentTarget && !importing && setOpen(false)}
        >
          <Card role="dialog" aria-modal="true" aria-label={`Importer depuis ${label}`} className="flex max-h-[85vh] w-full max-w-2xl flex-col">
            <div className="border-b border-slate-100 p-5">
              <h2 className="font-semibold text-slate-900">Importer depuis {label}</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSubmittedQuery(query.trim());
                }}
                className="mt-3 flex gap-2"
              >
                <label htmlFor="remote-search" className="sr-only">
                  Rechercher
                </label>
                <input
                  id="remote-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={provider === 'notion' ? 'Rechercher une page' : 'Rechercher un fichier'}
                  className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
                <Button type="submit" variant="secondary" size="sm">
                  Rechercher
                </Button>
              </form>
              {!submittedQuery && provider !== 'notion' && (
                <nav aria-label="Dossier" className="mt-3 flex flex-wrap items-center gap-1 text-sm">
                  {path.map((p, i) => (
                    <span key={`${p.id}-${i}`} className="flex items-center gap-1">
                      {i > 0 && <span className="text-slate-300">/</span>}
                      <button
                        type="button"
                        onClick={() => setPath(path.slice(0, i + 1))}
                        className={i === path.length - 1 ? 'font-medium text-slate-900' : 'text-brand-700 hover:text-brand-800'}
                      >
                        {p.name}
                      </button>
                    </span>
                  ))}
                </nav>
              )}
              {submittedQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSubmittedQuery('');
                  }}
                  className="mt-2 text-xs font-medium text-brand-700 hover:text-brand-800"
                >
                  ← Revenir à l&apos;arborescence
                </button>
              )}
            </div>

            <div className="min-h-[12rem] flex-1 overflow-y-auto">
              {loading ? (
                <p className="p-6 text-center text-sm text-slate-500">Chargement…</p>
              ) : error ? (
                <p className="p-6 text-center text-sm text-danger-600">{error}</p>
              ) : items && items.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  {provider === 'notion'
                    ? 'Aucune page partagée avec l’application. Reconnectez Notion et cochez les pages à rendre accessibles.'
                    : 'Aucun élément ici.'}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {(items ?? []).map((item) => {
                    const isFolder = item.kind === 'folder';
                    const checked = selected.has(item.id);
                    return (
                      <li key={item.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                        {isFolder ? (
                          <button
                            type="button"
                            onClick={() => setPath([...path, { id: item.id, name: item.name }])}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left font-medium text-slate-800 hover:text-brand-700"
                          >
                            <span aria-hidden>📁</span>
                            <span className="truncate">{item.name}</span>
                          </button>
                        ) : (
                          <label className={`flex min-w-0 flex-1 items-center gap-3 ${item.importable ? 'cursor-pointer' : 'opacity-50'}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!item.importable || (!checked && selected.size >= MAX_SELECTION)}
                              onChange={() => toggle(item)}
                              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                            />
                            <span className="truncate text-slate-800">{item.name}</span>
                          </label>
                        )}
                        {!isFolder && !item.importable && <span className="text-xs text-slate-500">Format non pris en charge</span>}
                        {item.modifiedTime && (
                          <span className="hidden flex-shrink-0 text-xs text-slate-500 sm:inline">
                            {new Date(item.modifiedTime).toLocaleDateString('fr-FR')}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-4">
              <p className="text-xs text-slate-500">
                {selected.size} sélectionné{selected.size > 1 ? 's' : ''} sur {MAX_SELECTION} au maximum
              </p>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" size="sm" disabled={importing} onClick={() => setOpen(false)}>
                  Annuler
                </Button>
                <Button type="button" size="sm" disabled={importing || selected.size === 0} onClick={() => void importSelected()}>
                  {importing ? 'Import en cours…' : 'Importer'}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
