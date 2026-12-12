'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { describeFailedResponse } from '@/lib/userErrors';
import type { GeneratedDocumentExport } from '@/types/database';

export type SaveDestination = 'google' | 'microsoft' | 'dropbox' | 'notion';

const DESTINATION_LABELS: Record<SaveDestination, string> = {
  google: 'Google Drive',
  microsoft: 'OneDrive',
  dropbox: 'Dropbox',
  notion: 'Notion',
};

interface NotionDestination {
  id: string;
  kind: 'page' | 'data_source';
  name: string;
}

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

// Enregistre un document généré dans un outil connecté (docs/roadmap.md item
// 83) : fichier dans Drive, OneDrive ou Dropbox, ou page Notion.
export default function GeneratedDocSaveCard({
  id,
  destinations,
  exports,
  canManageConnectors,
}: {
  id: string;
  /** Comptes connectés avec le droit « Enregistrer ». */
  destinations: SaveDestination[];
  exports: GeneratedDocumentExport[];
  canManageConnectors: boolean;
}) {
  const router = useRouter();
  const [destination, setDestination] = useState<SaveDestination | ''>(destinations[0] ?? '');
  const [format, setFormat] = useState<'pdf' | 'docx'>('pdf');
  const [notionQuery, setNotionQuery] = useState('');
  const [notionOptions, setNotionOptions] = useState<NotionDestination[] | null>(null);
  const [notionTarget, setNotionTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string; url?: string | null } | null>(null);

  async function loadNotion(query: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/generated-documents/notion-destinations${query ? `?q=${encodeURIComponent(query)}` : ''}`);
      if (!res.ok) {
        setMessage({ ok: false, text: describeFailedResponse(res.status, await res.text().catch(() => '')) });
        return;
      }
      const body = (await res.json()) as { destinations: NotionDestination[] };
      setNotionOptions(body.destinations);
      setNotionTarget(body.destinations[0] ? `${body.destinations[0].kind}:${body.destinations[0].id}` : '');
    } catch {
      setMessage({ ok: false, text: 'Impossible de contacter le serveur.' });
    } finally {
      setBusy(false);
    }
  }

  // Notion proposé en premier : ses pages se chargent d'emblée.
  useEffect(() => {
    if (destinations[0] === 'notion') void loadNotion('');
  }, []);

  async function save() {
    if (!destination) return;
    const [kind, targetId] = notionTarget.split(':');
    if (destination === 'notion' && !targetId) {
      setMessage({ ok: false, text: 'Choisissez la page ou la base Notion de destination.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/generated-documents/${id}/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination,
          format,
          ...(destination === 'notion' ? { notionTarget: { id: targetId, kind } } : {}),
        }),
      });
      if (!res.ok) {
        setMessage({ ok: false, text: describeFailedResponse(res.status, await res.text().catch(() => '')) });
        return;
      }
      const entry = (await res.json()) as GeneratedDocumentExport;
      setMessage({ ok: true, text: `Enregistré : ${entry.label}.`, url: entry.url });
      router.refresh();
    } catch {
      setMessage({ ok: false, text: 'Impossible de contacter le serveur.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-5">
      <p className="text-sm font-semibold text-slate-900">Enregistrer dans vos outils</p>
      {destinations.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">
          Connectez Google Drive, OneDrive, Dropbox ou Notion avec le droit « Enregistrer »
          {canManageConnectors ? (
            <>
              {' '}
              depuis la page{' '}
              <Link href="/dashboard/connecteurs" className="font-medium text-brand-700 hover:text-brand-800">
                Connecteurs
              </Link>
              .
            </>
          ) : (
            ' : un administrateur peut le faire depuis la page Connecteurs.'
          )}
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`save-dest-${id}`} className="text-xs font-medium text-slate-600">
                Destination
              </label>
              <select
                id={`save-dest-${id}`}
                value={destination}
                onChange={(e) => {
                  const next = e.target.value as SaveDestination;
                  setDestination(next);
                  setMessage(null);
                  if (next === 'notion' && notionOptions === null) void loadNotion('');
                }}
                className={fieldClass}
              >
                {destinations.map((d) => (
                  <option key={d} value={d}>
                    {DESTINATION_LABELS[d]}
                  </option>
                ))}
              </select>
            </div>
            {destination !== 'notion' && (
              <div className="space-y-1">
                <label htmlFor={`save-format-${id}`} className="text-xs font-medium text-slate-600">
                  Format
                </label>
                <select
                  id={`save-format-${id}`}
                  value={format}
                  onChange={(e) => setFormat(e.target.value === 'docx' ? 'docx' : 'pdf')}
                  className={fieldClass}
                >
                  <option value="pdf">PDF</option>
                  <option value="docx">Word</option>
                </select>
              </div>
            )}
          </div>

          {destination === 'notion' && (
            <div className="space-y-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadNotion(notionQuery.trim());
                }}
                className="flex gap-2"
              >
                <label htmlFor={`notion-search-${id}`} className="sr-only">
                  Rechercher une page ou une base Notion
                </label>
                <input
                  id={`notion-search-${id}`}
                  value={notionQuery}
                  onChange={(e) => setNotionQuery(e.target.value)}
                  placeholder="Rechercher une page ou une base"
                  className={fieldClass}
                />
                <Button type="submit" variant="secondary" size="sm" disabled={busy}>
                  Chercher
                </Button>
              </form>
              {notionOptions && notionOptions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Aucune page trouvée. Dans Notion, partagez la page ou la base voulue avec Corpus.ai (menu « … », Connexions).
                </p>
              ) : (
                notionOptions && (
                  <select
                    aria-label="Page ou base Notion de destination"
                    value={notionTarget}
                    onChange={(e) => setNotionTarget(e.target.value)}
                    className={fieldClass}
                  >
                    {notionOptions.map((o) => (
                      <option key={o.id} value={`${o.kind}:${o.id}`}>
                        {o.kind === 'data_source' ? `Base : ${o.name}` : `Sous la page : ${o.name}`}
                      </option>
                    ))}
                  </select>
                )
              )}
            </div>
          )}

          <Button type="button" size="sm" disabled={busy || !destination} onClick={() => void save()}>
            {busy ? 'Enregistrement…' : destination === 'notion' ? 'Créer la page Notion' : 'Enregistrer'}
          </Button>
          {message && (
            <p className={`text-sm ${message.ok ? 'text-success-700' : 'text-danger-600'}`}>
              {message.text}{' '}
              {message.url && (
                <a href={message.url} target="_blank" rel="noopener noreferrer" className="font-medium underline">
                  Ouvrir
                </a>
              )}
            </p>
          )}
        </div>
      )}

      {exports.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100 pt-2 text-sm">
          {exports.slice(0, 5).map((e) => (
            <li key={`${e.provider}-${e.at}`} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0 truncate text-slate-700">{e.label}</span>
              <span className="flex flex-shrink-0 items-center gap-2 text-xs text-slate-500">
                {new Date(e.at).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' })}
                {e.url && (
                  <a href={e.url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 hover:text-brand-800">
                    Ouvrir
                  </a>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
