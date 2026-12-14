'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Card } from '@/components/ui/Card';

export interface TrashedDocument {
  id: string;
  filename: string;
  deletedAt: string;
  purgeAt: string;
}

const RESTORE_BATCH = 20;

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' });
}

// Corbeille des documents d'un corpus (roadmap V2 P6.7) : restaurer, ou supprimer définitivement.
export default function DocumentTrashList({ documents }: { documents: TrashedDocument[] }) {
  const confirm = useConfirm();
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<'restore' | 'delete' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const allSelected = documents.length > 0 && selected.size === documents.length;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function run(action: 'restore' | 'delete') {
    const ids = [...selected];
    const count = ids.length;
    if (
      action === 'delete' &&
      !(await confirm({
        title: `Supprimer définitivement ${count} document${count > 1 ? 's' : ''} ?`,
        message: 'Le document et son original sont effacés tout de suite : il ne pourra plus être restauré.',
        confirmLabel: 'Supprimer définitivement',
        tone: 'danger',
      }))
    ) {
      return;
    }
    setBusy(action);
    setMessage(null);
    let done = 0;
    let firstError: string | null = null;
    for (let i = 0; i < ids.length; i += RESTORE_BATCH) {
      const res = await fetch('/api/documents/trash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, documentIds: ids.slice(i, i + RESTORE_BATCH) }),
      }).catch(() => null);
      const body = res ? await res.json().catch(() => ({})) : {};
      if (!res?.ok) {
        firstError = body.error || 'L’opération a échoué.';
        break;
      }
      done += body.done ?? 0;
      firstError ??= body.error ?? null;
    }
    setBusy(null);
    setSelected(new Set());
    const verb = action === 'restore' ? 'restauré' : 'supprimé';
    setMessage(
      [
        done > 0 ? `${done} document${done > 1 ? 's' : ''} ${verb}${done > 1 ? 's' : ''}${action === 'restore' ? ', en cours de relecture' : ''}.` : '',
        firstError ?? '',
      ]
        .filter(Boolean)
        .join(' ')
    );
    router.refresh();
  }

  return (
    <div>
      <div className="mb-2 flex min-h-9 flex-wrap items-center gap-x-4 gap-y-2 px-5 text-sm">
        <label className="flex items-center gap-2 text-slate-600">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() => setSelected(allSelected ? new Set() : new Set(documents.map((d) => d.id)))}
            className="h-4 w-4 rounded border-slate-300"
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
              onClick={() => run('restore')}
              disabled={busy !== null}
              className="rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-slate-700 disabled:opacity-50"
            >
              {busy === 'restore' ? 'Restauration...' : 'Restaurer'}
            </button>
            <button
              type="button"
              onClick={() => run('delete')}
              disabled={busy !== null}
              className="rounded-full bg-danger-50 px-3 py-1 text-xs font-medium text-danger-600 transition-colors hover:bg-danger-100 hover:text-danger-700 disabled:opacity-50"
            >
              {busy === 'delete' ? 'Suppression...' : 'Supprimer définitivement'}
            </button>
          </>
        )}
        {message && <span className="text-xs text-slate-600">{message}</span>}
      </div>
      <Card className="divide-y divide-slate-100">
        {documents.map((doc) => (
          <label key={doc.id} className="flex cursor-pointer items-center gap-3 px-5 py-4 text-sm">
            <input
              type="checkbox"
              checked={selected.has(doc.id)}
              onChange={() => toggle(doc.id)}
              className="h-4 w-4 flex-shrink-0 rounded border-slate-300"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-slate-900">{doc.filename}</span>
              <span className="mt-0.5 block text-xs text-slate-500">
                Mis à la corbeille le {formatDay(doc.deletedAt)} · supprimé définitivement le {formatDay(doc.purgeAt)}
              </span>
            </span>
          </label>
        ))}
      </Card>
    </div>
  );
}
