'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, Input, Select } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ListSelectionBar, ShowMore, useListTools } from '@/components/ListTools';
import { idsByCorpus, type LeadItem } from '@/lib/agent/leadItems';
import { postBatch, runInBatches, type BatchResult } from '@/lib/lists/batches';

const LEVELS: Record<LeadItem['level'], { label: string; className: string }> = {
  callback: { label: 'Rappel demandé', className: 'border-brand-200 bg-brand-50 text-brand-700' },
  chaud: { label: 'Prospect chaud', className: 'border-success-200 bg-success-50 text-success-700' },
  tiede: { label: 'Prospect tiède', className: 'border-brass-200 bg-brass-50 text-brass-700' },
  froid: { label: 'Prospect froid', className: 'border-slate-200 bg-white text-slate-500' },
};

function formatLeadDate(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

export default function LeadsList({
  leads,
  corpora,
  initialCorpus = 'all',
}: {
  leads: LeadItem[];
  /** Page Prospects : corpus à nommer et à filtrer ; absent dans l'onglet d'un corpus. */
  corpora?: { id: string; name: string }[];
  initialCorpus?: string;
}) {
  const confirm = useConfirm();
  const router = useRouter();
  const [group, setGroup] = useState<'all' | 'reachable' | 'anonymous'>(corpora ? 'all' : 'reachable');
  const [corpus, setCorpus] = useState(initialCorpus);
  const [level, setLevel] = useState<'all' | LeadItem['level']>('all');
  const [query, setQuery] = useState('');
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const corpusNames = useMemo(() => new Map(corpora?.map((c) => [c.id, c.name])), [corpora]);
  const kept = useMemo(() => leads.filter((l) => !deleted.has(l.id) && (corpus === 'all' || l.chatbotId === corpus)), [leads, deleted, corpus]);
  const reachableCount = kept.filter((l) => l.reachable).length;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return kept.filter(
      (l) => (group === 'all' || l.reachable === (group === 'reachable')) && (level === 'all' || l.level === level) && (!q || `${l.contact} ${l.summary}`.toLowerCase().includes(q))
    );
  }, [kept, group, level, query]);
  const ids = useMemo(() => filtered.map((l) => l.id), [filtered]);
  const tools = useListTools(ids, JSON.stringify([group, level, query, corpus]));

  async function remove(selection: string[]) {
    const s = selection.length > 1 ? 's' : '';
    if (!(await confirm({ title: `Supprimer ${selection.length.toLocaleString('fr-FR')} prospect${s} ?`, message: 'La suppression est définitive. Les conversations restent dans leur corpus, onglet Suivi.', confirmLabel: 'Supprimer', tone: 'danger' }))) return;
    setBusy(true);
    setMessage(null);
    const result: Pick<BatchResult, 'doneIds' | 'count' | 'error'> = { doneIds: [], count: 0, error: null };
    for (const [chatbotId, corpusIds] of idsByCorpus(leads, selection)) {
      const part = await runInBatches(corpusIds, (batch) => postBatch(`/api/chatbots/${chatbotId}/leads`, { action: 'delete', ids: batch }));
      result.doneIds.push(...part.doneIds);
      result.count += part.count;
      result.error = part.error;
      if (part.error) break;
    }
    setBusy(false);
    setDeleted((prev) => new Set([...prev, ...result.doneIds]));
    tools.clear();
    const done = result.count > 0 ? `${result.count.toLocaleString('fr-FR')} prospect${result.count > 1 ? 's supprimés' : ' supprimé'}.` : '';
    setMessage({ text: [done, result.error].filter(Boolean).join(' '), error: !!result.error });
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className={`grid gap-2 ${corpora ? 'sm:grid-cols-3 lg:grid-cols-[minmax(14rem,2fr)_minmax(0,1fr)_auto_auto]' : 'sm:grid-cols-[minmax(14rem,2fr)_auto_auto]'}`}>
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher : email, téléphone, besoin…" aria-label="Rechercher un prospect" className={corpora ? 'sm:col-span-3 lg:col-span-1' : ''} />
        {corpora && (
          <Select value={corpus} onChange={(e) => setCorpus(e.target.value)} aria-label="Filtrer par corpus">
            <option value="all">Tous les corpus</option>
            {corpora.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
        <Select value={group} onChange={(e) => setGroup(e.target.value as typeof group)} aria-label="Filtrer par coordonnées">
          {corpora && <option value="all">Avec ou sans coordonnées ({kept.length.toLocaleString('fr-FR')})</option>}
          <option value="reachable">À recontacter ({reachableCount.toLocaleString('fr-FR')})</option>
          <option value="anonymous">Sans coordonnées ({(kept.length - reachableCount).toLocaleString('fr-FR')})</option>
        </Select>
        <Select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} aria-label="Filtrer par intérêt">
          <option value="all">Tous les niveaux</option>
          {(Object.keys(LEVELS) as LeadItem['level'][]).map((key) => (
            <option key={key} value={key}>
              {LEVELS[key].label}
            </option>
          ))}
        </Select>
      </div>
      {message && <p role="status" className={`text-sm ${message.error ? 'text-danger-600' : 'text-success-700'}`}>{message.text}</p>}
      <Card className="divide-y divide-slate-100 overflow-hidden">
        {filtered.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            {query || level !== 'all' || corpora ? 'Aucun prospect ne correspond à ces filtres.' : group === 'reachable' ? 'Personne à recontacter pour l’instant.' : 'Aucun visiteur sans coordonnées.'}
          </p>
        ) : (
          <ListSelectionBar tools={tools} matchingIds={ids} noun="prospect" busy={busy}>
            <Button size="sm" variant="danger" disabled={busy || tools.selectedIds.length === 0} onClick={() => remove(tools.selectedIds)}>
              {busy ? 'Suppression…' : 'Supprimer la sélection'}
            </Button>
          </ListSelectionBar>
        )}
        {filtered.slice(0, tools.visibleIds.length).map((lead) => (
          <div key={lead.id} className="px-5 py-4 text-sm">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={tools.isSelected(lead.id)}
              disabled={busy}
              onChange={() => tools.toggle(lead.id)}
              className="mt-0.5 h-5 w-5 flex-shrink-0 rounded border-slate-500"
            />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${LEVELS[lead.level].className}`}>{LEVELS[lead.level].label}</span>
                <span className="break-words font-medium text-slate-900">{lead.contact || 'Coordonnées non données'}</span>
                <span className="text-xs text-slate-500 sm:ml-auto">{formatLeadDate(lead.createdAt)}</span>
              </span>
              {lead.summary && <span className="mt-1.5 block whitespace-pre-line text-slate-600">{lead.summary}</span>}
            </span>
          </label>
          {corpora && (
            <Link href={`/dashboard/chatbots/${lead.chatbotId}?tab=conversations`} className="ml-8 mt-1.5 inline-block font-medium text-brand-700 hover:text-brand-800">
              {corpusNames.get(lead.chatbotId)} : voir les conversations
            </Link>
          )}
          </div>
        ))}
        <ShowMore tools={tools} total={filtered.length} />
      </Card>
    </div>
  );
}
