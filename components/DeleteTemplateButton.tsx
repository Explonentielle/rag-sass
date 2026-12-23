'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/ui/ConfirmDialog';

/** `endpoint` : route de suppression d'un autre genre de modèle (modèles de catalogue, roadmap V2 P3.21). */
export default function DeleteTemplateButton({ templateId, endpoint }: { templateId: string; endpoint?: string }) {
  const confirm = useConfirm();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleDelete() {
    if (!(await confirm({ title: 'Supprimer ce modèle ?', message: 'Les corpus qui l’utilisent déjà ne sont pas affectés.', confirmLabel: 'Supprimer', tone: 'danger' }))) {
      return;
    }
    setLoading(true);
    const res = await fetch(endpoint ?? `/api/templates/${templateId}`, { method: 'DELETE' });
    setLoading(false);
    if (res.ok) router.refresh();
  }

  return (
    <button
      onClick={handleDelete}
      disabled={loading}
      className="rounded-full bg-danger-50 px-2.5 py-1 text-xs font-medium text-danger-600 transition-colors hover:bg-danger-100 hover:text-danger-700 disabled:opacity-50"
    >
      Supprimer
    </button>
  );
}
