'use client';

import { useState } from 'react';
import { DEFAULT_LIST_PAGE_SIZE, LIST_PAGE_SIZES } from '@/lib/documents/listView';
import { Button } from '@/components/ui/Button';

// Outils communs des listes chargées dans le navigateur : nombre de lignes affichées, sélection, « Afficher plus ».

export interface ListTools {
  pageSize: number;
  setPageSize: (size: number) => void;
  /** Identifiants affichés, dans l'ordre de la liste. */
  visibleIds: string[];
  showMore: () => void;
  /** Sélection limitée aux lignes qui répondent aux filtres : rien de caché n'est jamais supprimé. */
  selectedIds: string[];
  isSelected: (id: string) => boolean;
  toggle: (id: string) => void;
  select: (ids: string[]) => void;
  clear: () => void;
}

/** `matchingIds` : lignes qui répondent aux filtres. `filterKey` : change avec les filtres, ce qui vide la sélection. */
export function useListTools(matchingIds: string[], filterKey: string): ListTools {
  const [pageSize, setPageSize] = useState<number>(DEFAULT_LIST_PAGE_SIZE);
  const [shown, setShown] = useState<number>(DEFAULT_LIST_PAGE_SIZE);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [lastKey, setLastKey] = useState(filterKey);
  if (lastKey !== filterKey) {
    setLastKey(filterKey);
    setShown(pageSize);
    setSelected(new Set());
  }

  return {
    pageSize,
    setPageSize: (size) => {
      setPageSize(size);
      setShown(size);
    },
    visibleIds: matchingIds.slice(0, shown),
    showMore: () => setShown((n) => n + pageSize),
    selectedIds: matchingIds.filter((id) => selected.has(id)),
    isSelected: (id) => selected.has(id),
    toggle: (id) =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    select: (ids) => setSelected(new Set(ids)),
    clear: () => setSelected(new Set()),
  };
}

const fr = (n: number) => n.toLocaleString('fr-FR');

export function PageSizeButtons({ tools, noun }: { tools: ListTools; noun: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1 text-sm text-slate-600" role="group" aria-label={`Nombre de ${noun} affichés`}>
      <span className="mr-1">Afficher</span>
      {LIST_PAGE_SIZES.map((size) => (
        <button
          key={size}
          type="button"
          aria-pressed={size === tools.pageSize}
          onClick={() => tools.setPageSize(size)}
          className={`min-h-8 rounded-md px-2 ${size === tools.pageSize ? 'bg-slate-900 font-medium text-white' : 'hover:bg-slate-200'}`}
        >
          {size}
        </button>
      ))}
    </div>
  );
}

/** Barre au-dessus d'une liste : sélection des lignes affichées, puis de toutes celles qui répondent aux filtres, et actions. */
export function ListSelectionBar({
  tools,
  matchingIds,
  noun,
  busy = false,
  children,
}: {
  tools: ListTools;
  matchingIds: string[];
  /** Nom au singulier : « conversation », « action »… */
  noun: string;
  busy?: boolean;
  /** Boutons d'action, inactifs tant que rien n'est sélectionné. */
  children: React.ReactNode;
}) {
  const total = matchingIds.length;
  const count = tools.selectedIds.length;
  const allVisible = tools.visibleIds.length > 0 && tools.visibleIds.every(tools.isSelected);
  const plural = (n: number) => `${fr(n)} ${noun}${n > 1 ? 's' : ''}`;

  return (
    <div className={`space-y-2 px-5 py-2.5 text-sm ${count > 0 ? 'bg-brand-50' : 'bg-slate-50'}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex min-h-9 items-center gap-2 text-slate-700">
          <input
            type="checkbox"
            checked={allVisible}
            disabled={busy || total === 0}
            onChange={() => (allVisible ? tools.clear() : tools.select([...new Set([...tools.selectedIds, ...tools.visibleIds])]))}
            className="h-5 w-5 rounded border-slate-500"
          />
          Tout sélectionner{total > tools.visibleIds.length ? ` (${fr(tools.visibleIds.length)} à l’écran)` : ''}
        </label>
        {total > tools.visibleIds.length && count < total && (
          <button type="button" disabled={busy} onClick={() => tools.select(matchingIds)} className="min-h-9 font-medium text-brand-700 underline hover:text-brand-800 disabled:opacity-50">
            Sélectionner les {plural(total)}
          </button>
        )}
        {count > 0 && (
          <button type="button" disabled={busy} onClick={tools.clear} className="min-h-9 text-slate-600 hover:text-slate-900 disabled:opacity-50">
            Annuler
          </button>
        )}
        <div className="flex flex-wrap gap-2 sm:ml-auto">{children}</div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="text-slate-600" role="status">
          {count > 0 ? `Sélection : ${fr(count)} sur ${plural(total)}` : plural(total)}
        </span>
        {total > DEFAULT_LIST_PAGE_SIZE && <PageSizeButtons tools={tools} noun={`${noun}s`} />}
      </div>
    </div>
  );
}

export function ShowMore({ tools, total }: { tools: ListTools; total: number }) {
  const left = total - tools.visibleIds.length;
  if (left <= 0) return null;
  return (
    <div className="flex justify-center px-5 py-3">
      <Button size="sm" variant="secondary" onClick={tools.showMore}>
        Afficher {fr(Math.min(tools.pageSize, left))} de plus (encore {fr(left)})
      </Button>
    </div>
  );
}
