'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BULK_DELETE_MAX } from '@/lib/documents/bulkDeleteLimit';
import { useConfirm } from '@/components/ui/ConfirmDialog';

// Sélection multiple de documents (pages Documents et Connaissances) : la liste
// reste rendue côté serveur, seules les cases et la barre d'action sont ici.

interface SelectionState {
  selected: Set<string>;
  toggle: (id: string) => void;
}

const SelectionContext = createContext<SelectionState | null>(null);

const plural = (count: number) => `${count.toLocaleString('fr-FR')} document${count > 1 ? 's' : ''}`;

// Documents importés : corbeille ; documents générés : suppression définitive (pas de corbeille pour eux).
const KINDS = {
  imported: {
    url: '/api/documents/bulk-delete',
    title: (count: number) => `Mettre ${plural(count)} à la corbeille ?`,
    message: (count: number) => `Le corpus ne s’en servira plus. Vous pourrez ${count > 1 ? 'les' : 'le'} restaurer pendant 30 jours depuis la corbeille, en bas de l’onglet Connaissances du corpus.`,
    confirmLabel: 'Mettre à la corbeille',
  },
  generated: {
    url: '/api/generated-documents/bulk-delete',
    title: (count: number) => `Supprimer ${plural(count)} ?`,
    message: () => 'La suppression est définitive. Ils sont aussi retirés de la mémoire de leur corpus et leurs envois planifiés sont annulés.',
    confirmLabel: 'Supprimer',
  },
} as const;

export function DocumentSelectionProvider({
  documentIds,
  kind = 'imported',
  children,
}: {
  documentIds: string[];
  kind?: keyof typeof KINDS;
  children: React.ReactNode;
}) {
  const confirm = useConfirm();
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const idsKey = documentIds.join(',');

  // Après une suppression ou un rafraîchissement, on oublie les documents qui ne sont plus listés.
  useEffect(() => {
    const present = new Set(idsKey ? idsKey.split(',') : []);
    setSelected((prev) => new Set([...prev].filter((id) => present.has(id))));
  }, [idsKey]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allSelected = documentIds.length > 0 && selected.size === documentIds.length;

  // Par lots de BULK_DELETE_MAX envoyés à la suite : une seule action, quel que
  // soit le nombre de documents, et chaque requête reste courte côté serveur.
  async function handleDelete() {
    const ids = [...selected];
    const count = ids.length;
    const texts = KINDS[kind];
    if (!(await confirm({ title: texts.title(count), message: texts.message(count), confirmLabel: texts.confirmLabel, tone: 'danger' }))) return;
    setDeleting(true);
    setError(null);
    let done = 0;
    let failed = 0;
    for (let i = 0; i < ids.length; i += BULK_DELETE_MAX) {
      const batch = ids.slice(i, i + BULK_DELETE_MAX);
      if (count > BULK_DELETE_MAX) setProgress(`${done} / ${count} supprimés…`);
      const res = await fetch(texts.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentIds: batch }),
      }).catch(() => null);
      const body = res ? await res.json().catch(() => ({})) : {};
      if (!res?.ok) {
        setError(`${done > 0 ? `${done} supprimés, puis échec : ` : ''}${body.error || 'la suppression a échoué.'}`);
        break;
      }
      failed += body.failed ?? 0;
      done += batch.length - (body.failed ?? 0);
    }
    setDeleting(false);
    setProgress(null);
    if (failed > 0) setError(`${failed} document${failed > 1 ? 's' : ''} n’ont pas pu être supprimés.`);
    setSelected(new Set());
    router.refresh();
  }

  return (
    <SelectionContext.Provider value={{ selected, toggle }}>
      {documentIds.length > 0 && (
        <div className="mb-2 flex min-h-9 flex-wrap items-center gap-x-4 gap-y-2 px-5 text-sm">
          <label className="flex items-center gap-2 text-slate-600">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => setSelected(allSelected ? new Set() : new Set(documentIds))}
              className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
            />
            Tout sélectionner
          </label>
          {selected.size > 0 && (
            <>
              <span className="text-slate-500">
                {selected.size} sélectionné{selected.size > 1 ? 's' : ''}
              </span>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="rounded-full bg-danger-50 px-3 py-1 text-xs font-medium text-danger-600 transition-colors hover:bg-danger-100 hover:text-danger-700 disabled:opacity-50"
              >
                {deleting ? (progress ?? 'Suppression...') : 'Supprimer la sélection'}
              </button>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                disabled={deleting}
                className="text-xs font-medium text-slate-500 hover:text-slate-700"
              >
                Annuler
              </button>
            </>
          )}
          {error && <span className="text-xs text-danger-600">{error}</span>}
        </div>
      )}
      {children}
    </SelectionContext.Provider>
  );
}

export function DocumentCheckbox({ documentId, label }: { documentId: string; label: string }) {
  const selection = useContext(SelectionContext);
  if (!selection) return null;
  return (
    <input
      type="checkbox"
      aria-label={`Sélectionner ${label}`}
      checked={selection.selected.has(documentId)}
      onChange={() => selection.toggle(documentId)}
      className="h-4 w-4 flex-shrink-0 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
    />
  );
}
