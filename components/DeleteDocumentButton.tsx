'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/ui/ConfirmDialog';

export default function DeleteDocumentButton({ documentId }: { documentId: string }) {
  const confirm = useConfirm();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleDelete(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!(await confirm({ title: 'Mettre ce document à la corbeille ?', message: 'Le corpus ne s’en servira plus. Vous pourrez le restaurer pendant 30 jours depuis la corbeille, en bas de l’onglet Connaissances du corpus.', confirmLabel: 'Mettre à la corbeille', tone: 'danger' }))) {
      return;
    }
    setLoading(true);
    const res = await fetch(`/api/documents/${documentId}`, { method: 'DELETE' });
    setLoading(false);
    if (res.ok) router.refresh();
  }

  return (
    <button
      onClick={handleDelete}
      disabled={loading}
      className="rounded-full bg-danger-50 px-2.5 py-1 text-xs font-medium text-danger-600 transition-colors hover:bg-danger-100 hover:text-danger-700 disabled:opacity-50"
    >
      {loading ? '...' : 'Supprimer'}
    </button>
  );
}
