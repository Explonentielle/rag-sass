'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { describeFailedResponse } from '@/lib/userErrors';
import { useConfirm } from '@/components/ui/ConfirmDialog';

export default function DeleteGeneratedDocButton({ id, title }: { id: string; title: string }) {
  const confirm = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!(await confirm({ title: `Supprimer « ${title} » ?`, message: 'Il sera aussi retiré de la mémoire de son corpus et ses envois planifiés seront annulés.', confirmLabel: 'Supprimer', tone: 'danger' }))) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/generated-documents/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      router.push('/dashboard/bibliotheque/generes');
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void remove()}
        disabled={busy}
        className="text-sm font-medium text-danger-700 hover:text-danger-800 disabled:opacity-60"
      >
        {busy ? 'Suppression…' : 'Supprimer le document'}
      </button>
      {error && <p className="mt-1 text-sm text-danger-600">{error}</p>}
    </div>
  );
}
