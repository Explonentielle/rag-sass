'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Input, Select } from '@/components/ui/Card';
import { PageSizeButtons, ShowMore, useListTools } from '@/components/ListTools';
import { MCP_TOOL_LABELS } from '@/lib/mcp/toolLabels';

export interface McpJournalRow {
  id: string;
  tool: string;
  summary: string;
  createdAt: string;
  keyName: string | null;
  corpusName: string | null;
  restorable: boolean;
  restoredAt: string | null;
}

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

// Journal des écritures faites par MCP (migration 0066) : qui a changé quoi, et retour à l'ancienne version des réglages.
export default function McpWriteJournal({ rows }: { rows: McpJournalRow[] }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const [query, setQuery] = useState('');
  const [corpus, setCorpus] = useState('all');
  const [tool, setTool] = useState('all');
  const corpora = useMemo(() => [...new Set(rows.map((r) => r.corpusName).filter((n): n is string => !!n))].sort((a, b) => a.localeCompare(b, 'fr')), [rows]);
  const toolNames = useMemo(() => [...new Set(rows.map((r) => r.tool))], [rows]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) => (corpus === 'all' || r.corpusName === corpus) && (tool === 'all' || r.tool === tool) && (!q || `${r.summary} ${r.keyName ?? ''}`.toLowerCase().includes(q))
    );
  }, [rows, query, corpus, tool]);
  const tools = useListTools(filtered.map((r) => r.id), JSON.stringify([query, corpus, tool]));

  async function restore(row: McpJournalRow) {
    const ok = await confirm({
      title: 'Restaurer l’ancienne version ?',
      message: `${MCP_TOOL_LABELS[row.tool] ?? row.tool} le ${dateTime(row.createdAt)} : la valeur d’avant cette modification remplace la valeur actuelle.`,
      confirmLabel: 'Restaurer',
    });
    if (!ok) return;
    setBusy(row.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/mcp-journal/${row.id}/restore`, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      setNotice(res.ok ? { tone: 'ok', text: body.message ?? 'Restauré.' } : { tone: 'error', text: body.error ?? 'Restauration impossible.' });
      if (res.ok) router.refresh();
    } catch {
      setNotice({ tone: 'error', text: 'Erreur réseau. Réessayez.' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <h3 className="font-display text-base font-bold text-slate-900">Journal des modifications par MCP</h3>
        <p className="text-sm text-slate-600">
          Ce que vos outils IA ont ajouté, modifié ou supprimé avec une clé, sur les 90 derniers jours. Un comportement, des réglages,
          des critères du catalogue ou un document modifiés se restaurent en un clic ; un document supprimé se restaure depuis la corbeille du corpus.
        </p>
      </div>
      {notice && <p className={`text-sm ${notice.tone === 'ok' ? 'text-success-600' : 'text-danger-600'}`}>{notice.text}</p>}
      {rows.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">Aucune modification par MCP pour l’instant.</p>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-[minmax(12rem,2fr)_minmax(10rem,1fr)_minmax(10rem,1fr)]">
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher : document, clé…" aria-label="Rechercher dans le journal" />
            <Select value={corpus} onChange={(e) => setCorpus(e.target.value)} aria-label="Filtrer par corpus">
              <option value="all">Tous les corpus</option>
              {corpora.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
            <Select value={tool} onChange={(e) => setTool(e.target.value)} aria-label="Filtrer par type de modification">
              <option value="all">Toutes les modifications</option>
              {toolNames.map((name) => (
                <option key={name} value={name}>
                  {MCP_TOOL_LABELS[name] ?? name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-slate-600" role="status">
              {filtered.length.toLocaleString('fr-FR')} modification{filtered.length > 1 ? 's' : ''}
            </span>
            {filtered.length > 25 && <PageSizeButtons tools={tools} noun="modifications" />}
          </div>
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white text-sm">
            {filtered.slice(0, tools.visibleIds.length).map((row) => (
              <li key={row.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900">
                    {MCP_TOOL_LABELS[row.tool] ?? row.tool}
                    {row.corpusName && <span className="font-normal text-slate-500"> · {row.corpusName}</span>}
                  </p>
                  <p className="truncate text-slate-600" title={row.summary}>
                    {row.summary}
                  </p>
                  <p className="text-xs text-slate-500">
                    {dateTime(row.createdAt)} · clé « {row.keyName ?? 'supprimée'} »
                  </p>
                </div>
                {row.restoredAt ? (
                  <span className="text-xs text-slate-500">Restaurée le {dateTime(row.restoredAt)}</span>
                ) : (
                  row.restorable && (
                    <button
                      type="button"
                      onClick={() => restore(row)}
                      disabled={busy !== null}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {busy === row.id ? 'Restauration…' : 'Restaurer l’ancienne version'}
                    </button>
                  )
                )}
              </li>
            ))}
          </ul>
          <ShowMore tools={tools} total={filtered.length} />
        </>
      )}
    </div>
  );
}
