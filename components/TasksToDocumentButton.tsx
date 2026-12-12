'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { describeFailedResponse } from '@/lib/userErrors';

// Enregistre la liste des tâches en cours comme document généré, pour la
// télécharger, l'envoyer ou l'ajouter à la mémoire d'un corpus.
export default function TasksToDocumentButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/generated-documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'tasks' }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      const { id } = (await res.json()) as { id: string };
      router.push(`/dashboard/bibliotheque/generes/${id}`);
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-right">
      <button
        type="button"
        onClick={() => void create()}
        disabled={busy}
        className="text-sm font-medium text-brand-700 hover:text-brand-800 disabled:opacity-60"
      >
        {busy ? 'Création du document…' : 'Exporter la liste en document →'}
      </button>
      {error && <p className="mt-1 text-xs text-danger-600">{error}</p>}
    </div>
  );
}
