'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, Input, Select } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ListSelectionBar, ShowMore, useListTools } from '@/components/ListTools';
import { postBatch, runInBatches } from '@/lib/lists/batches';

export interface LeadItem {
  id: string;
  /** « Rappel demandé », ou l'intérêt évalué. */
  level: 'callback' | 'chaud' | 'tiede' | 'froid';
  /** Coordonnées laissées, ou rappel demandé (roadmap V2 P6.33). */
  reachable: boolean;
  summary: string;
  contact: string;
  createdAt: string;
}

const LEVELS: Record<LeadItem['level'], { label: string; className: string }> = {
  callback: { label: 'Rappel demandé', className: 'border-brand-200 bg-brand-50 text-brand-700' },
  chaud: { label: 'Prospect chaud', className: 'border-success-200 bg-success-50 text-success-700' },
  tiede: { label: 'Prospect tiède', className: 'border-brass-200 bg-brass-50 text-brass-700' },
  froid: { label: 'Prospect froid', className: 'border-slate-200 bg-white text-slate-500' },
};

function formatLeadDate(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

export default function LeadsList({ chatbotId, leads }: { chatbotId: string; leads: LeadItem[] }) {
  const confirm = useConfirm();
  const router = useRouter();
  const [group, setGroup] = useState<'reachable' | 'anonymous'>('reachable');
  const [level, setLevel] = useState<'all' | LeadItem['level']>('all');
  const [query, setQuery] = useState('');
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const kept = useMemo(() => leads.filter((l) => !deleted.has(l.id)), [leads, deleted]);
  const reachableCount = kept.filter((l) => l.reachable).length;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return kept.filter(
      (l) => l.reachable === (group === 'reachable') && (level === 'all' || l.level === level) && (!q || `${l.contact} ${l.summary}`.toLowerCase().includes(q))
    );
  }, [kept, group, level, query]);
  const ids = useMemo(() => filtered.map((l) => l.id), [filtered]);
  const tools = useListTools(ids, JSON.stringify([group, level, query]));

  async function remove(selection: string[]) {
    const s = selection.length > 1 ? 's' : '';
    if (!(await confirm({ title: `Supprimer ${selection.length.toLocaleString('fr-FR')} prospect${s} ?`, message: 'La suppression est définitive. Les conversations restent dans l’onglet Suivi.', confirmLabel: 'Supprimer', tone: 'danger' }))) return;
    setBusy(true);
    setMessage(null);
    const result = await runInBatches(selection, (batch) => postBatch(`/api/chatbots/${chatbotId}/leads`, { action: 'delete', ids: batch }));
    setBusy(false);
    setDeleted((prev) => new Set([...prev, ...result.doneIds]));
    tools.clear();
    const done = result.count > 0 ? `${result.count.toLocaleString('fr-FR')} prospect${result.count > 1 ? 's supprimés' : ' supprimé'}.` : '';
    setMessage({ text: [done, result.error].filter(Boolean).join(' '), error: !!result.error });
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(14rem,2fr)_auto_auto]">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher : email, téléphone, besoin…" aria-label="Rechercher un prospect" />
        <Select value={group} onChange={(e) => setGroup(e.target.value as typeof group)} aria-label="Filtrer par coordonnées">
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
            {query || level !== 'all' ? 'Aucun prospect ne correspond à ces filtres.' : group === 'reachable' ? 'Personne à recontacter pour l’instant.' : 'Aucun visiteur sans coordonnées.'}
          </p>
        ) : (
          <ListSelectionBar tools={tools} matchingIds={ids} noun="prospect" busy={busy}>
            <Button size="sm" variant="danger" disabled={busy || tools.selectedIds.length === 0} onClick={() => remove(tools.selectedIds)}>
              {busy ? 'Suppression…' : 'Supprimer la sélection'}
            </Button>
          </ListSelectionBar>
        )}
        {filtered.slice(0, tools.visibleIds.length).map((lead) => (
          <label key={lead.id} className="flex cursor-pointer items-start gap-3 px-5 py-4 text-sm">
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
        ))}
        <ShowMore tools={tools} total={filtered.length} />
      </Card>
    </div>
  );
}
