'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import TaskRow, { type TaskRowData } from '@/components/TaskRow';
import { Input, Select } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ListSelectionBar, ShowMore, useListTools } from '@/components/ListTools';
import { postBatch, runInBatches } from '@/lib/lists/batches';

export interface TaskGroupData {
  title: string;
  tone?: 'danger';
  tasks: TaskRowData[];
}

// Listes de la page Actions (roadmap V2 P6.44) : recherche, filtres, et sélection multiple à la demande (le rond de
// chaque ligne sert déjà à terminer une action, une case permanente à côté prêterait à confusion).
export default function TaskLists({ groups, calendarLabel, done }: { groups: TaskGroupData[]; calendarLabel: string | null; done: boolean }) {
  const confirm = useConfirm();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<'all' | 'high'>('all');
  const [source, setSource] = useState('all');
  const [selecting, setSelecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const all = useMemo(() => groups.flatMap((g) => g.tasks), [groups]);
  const sources = useMemo(() => [...new Set(all.map((t) => t.sourceName).filter((s): s is string => !!s))].sort((a, b) => a.localeCompare(b, 'fr')), [all]);
  const matchingIds = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all
      .filter(
        (t) =>
          (priority === 'all' || t.priority === priority) &&
          (source === 'all' || (source === 'none' ? !t.sourceName : t.sourceName === source.slice(1))) &&
          (!q || `${t.title} ${t.description ?? ''}`.toLowerCase().includes(q))
      )
      .map((t) => t.id);
  }, [all, query, priority, source]);
  const tools = useListTools(matchingIds, JSON.stringify([query, priority, source, selecting, done]));
  const visible = new Set(tools.visibleIds);
  const matching = new Set(matchingIds);

  async function run(action: 'done' | 'pending' | 'delete') {
    const ids = tools.selectedIds;
    const n = `${ids.length.toLocaleString('fr-FR')} action${ids.length > 1 ? 's' : ''}`;
    if (action === 'delete' && !(await confirm({ title: `Supprimer ${n} ?`, message: 'La suppression est définitive.', confirmLabel: 'Supprimer', tone: 'danger' }))) return;
    setBusy(true);
    setMessage(null);
    const result = await runInBatches(ids, (batch) => postBatch('/api/tasks/bulk', { action, ids: batch }));
    setBusy(false);
    tools.clear();
    const s = result.count > 1 ? 's' : '';
    const verb = action === 'delete' ? `supprimée${s}` : action === 'done' ? `terminée${s}` : `remise${s} à faire`;
    const text = result.count > 0 ? `${result.count.toLocaleString('fr-FR')} action${s} ${verb}.` : '';
    setMessage({ text: [text, result.error].filter(Boolean).join(' '), error: !!result.error });
    router.refresh();
  }

  const nothing = busy || tools.selectedIds.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <div className="min-w-[14rem] flex-1">
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une action…" aria-label="Rechercher une action" />
        </div>
        <Select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className="shrink-0" aria-label="Filtrer par priorité">
          <option value="all">Toutes les priorités</option>
          <option value="high">Priorité haute</option>
        </Select>
        {sources.length > 0 && (
          <Select value={source} onChange={(e) => setSource(e.target.value)} className="shrink-0" aria-label="Filtrer par corpus">
            <option value="all">Tous les corpus</option>
            <option value="none">Sans corpus</option>
            {sources.map((name) => (
              <option key={name} value={`=${name}`}>
                {name}
              </option>
            ))}
          </Select>
        )}
        <Button type="button" variant="secondary" aria-pressed={selecting} onClick={() => setSelecting((v) => !v)}>
          {selecting ? 'Fin de la sélection' : 'Sélectionner'}
        </Button>
      </div>
      {message && <p role="status" className={`text-sm ${message.error ? 'text-danger-600' : 'text-success-700'}`}>{message.text}</p>}
      {selecting && matchingIds.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <ListSelectionBar tools={tools} matchingIds={matchingIds} noun="action" busy={busy}>
            <Button size="sm" variant="secondary" disabled={nothing} onClick={() => void run(done ? 'pending' : 'done')}>
              {done ? 'Remettre à faire' : 'Marquer comme faites'}
            </Button>
            <Button size="sm" variant="danger" disabled={nothing} onClick={() => void run('delete')}>
              Supprimer la sélection
            </Button>
          </ListSelectionBar>
        </div>
      )}
      {matchingIds.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-200 px-5 py-10 text-center text-sm text-slate-500">Aucune action ne correspond à ces filtres.</p>
      )}
      {groups.map((group) => {
        const shown = group.tasks.filter((t) => visible.has(t.id));
        if (shown.length === 0) return null;
        return (
          <section key={group.title} aria-label={group.title} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <h2
              className={`flex items-center gap-2 border-b border-slate-100 px-5 py-3 font-mono text-xs font-medium uppercase tracking-[0.1em] ${
                group.tone === 'danger' ? 'text-danger-700' : 'text-brand-700'
              }`}
            >
              {group.title}
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600">{group.tasks.filter((t) => matching.has(t.id)).length}</span>
            </h2>
            <ul className="divide-y divide-slate-100">
              {shown.map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  calendarLabel={calendarLabel}
                  selection={selecting ? { checked: tools.isSelected(t.id), onToggle: () => tools.toggle(t.id) } : undefined}
                />
              ))}
            </ul>
          </section>
        );
      })}
      <ShowMore tools={tools} total={matchingIds.length} />
    </div>
  );
}
