'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, Input, Select } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ListSelectionBar, ShowMore, useListTools } from '@/components/ListTools';
import { LEAD_STATUSES, LEAD_STATUS_LABELS, type LeadStatus } from '@/lib/agent/leadCard';
import { idsByCorpus, isToContact, LEVELS, type LeadItem } from '@/lib/agent/leadItems';
import { postBatch, runInBatches, type BatchResult } from '@/lib/lists/batches';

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
  // Le retour de la fiche ramène là d'où l'on vient.
  const from = corpora ? '' : '?de=corpus';
  const confirm = useConfirm();
  const router = useRouter();
  const [group, setGroup] = useState<'all' | 'anonymous' | LeadStatus>('nouveau');
  const [corpus, setCorpus] = useState(initialCorpus);
  const [query, setQuery] = useState('');
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const corpusNames = useMemo(() => new Map(corpora?.map((c) => [c.id, c.name])), [corpora]);
  const kept = useMemo(() => leads.filter((l) => !deleted.has(l.id) && (corpus === 'all' || l.chatbotId === corpus)), [leads, deleted, corpus]);
  const inGroup = (l: LeadItem, g: typeof group) => (g === 'all' ? true : g === 'anonymous' ? !l.reachable : g === 'nouveau' ? isToContact(l) : l.status === g);
  const countOf = (g: typeof group) => kept.filter((l) => inGroup(l, g)).length.toLocaleString('fr-FR');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return kept.filter(
      (l) => inGroup(l, group) && (!q || `${l.name} ${l.contact} ${l.summary}`.toLowerCase().includes(q))
    );
  }, [kept, group, query]);
  const ids = useMemo(() => filtered.map((l) => l.id), [filtered]);
  const tools = useListTools(ids, JSON.stringify([group, query, corpus]));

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
      <div className={`grid gap-2 ${corpora ? 'sm:grid-cols-2 lg:grid-cols-[minmax(14rem,2fr)_minmax(0,1fr)_auto]' : 'sm:grid-cols-[minmax(14rem,2fr)_auto]'}`}>
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher : nom, email, téléphone, besoin…" aria-label="Rechercher un prospect" className={corpora ? 'sm:col-span-2 lg:col-span-1' : ''} />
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
        <Select value={group} onChange={(e) => setGroup(e.target.value as typeof group)} aria-label="Filtrer par suivi">
          <option value="all">Tous ({countOf('all')})</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {LEAD_STATUS_LABELS[s]} ({countOf(s)})
            </option>
          ))}
          <option value="anonymous">Sans coordonnées ({countOf('anonymous')})</option>
        </Select>
      </div>
      {message && <p role="status" className={`text-sm ${message.error ? 'text-danger-600' : 'text-success-700'}`}>{message.text}</p>}
      <Card className="divide-y divide-slate-100 overflow-hidden">
        {filtered.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            {query || corpus !== 'all' ? 'Aucun prospect ne correspond à ces filtres.' : group === 'nouveau' ? 'Personne à contacter pour l’instant.' : 'Aucun prospect ici.'}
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
                {LEVELS[lead.level] && <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${LEVELS[lead.level]!.className}`}>{LEVELS[lead.level]!.label}</span>}
                <span className="break-words font-medium text-slate-900">{[lead.name, lead.contact].filter(Boolean).join(', ') || 'Coordonnées non données'}</span>
                {lead.status !== 'nouveau' && <span className="text-xs font-semibold text-slate-700">{LEAD_STATUS_LABELS[lead.status]}</span>}
                <span className="text-xs text-slate-500 sm:ml-auto">{formatLeadDate(lead.createdAt)}</span>
              </span>
              {lead.summary && <span className="mt-1.5 block whitespace-pre-line text-slate-600">{lead.summary}</span>}
            </span>
          </label>
          <p className="ml-8 mt-1.5 flex flex-wrap items-center gap-x-4 text-slate-600">
            <Link href={`/dashboard/prospects/${lead.id}${from}`} prefetch={false} className="font-semibold text-brand-700 hover:text-brand-800">
              Ouvrir la fiche
            </Link>
            {lead.hasConversation && (
              <Link href={`/dashboard/prospects/${lead.id}${from}#conversation`} prefetch={false} className="font-semibold text-brand-700 hover:text-brand-800">
                Voir la conversation
              </Link>
            )}
            {corpusNames.get(lead.chatbotId)}
          </p>
          </div>
        ))}
        <ShowMore tools={tools} total={filtered.length} />
      </Card>
    </div>
  );
}
