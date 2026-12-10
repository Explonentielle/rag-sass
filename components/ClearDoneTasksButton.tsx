'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';

// Vide la liste des actions terminées en une fois (roadmap V2 P6.8).
export default function ClearDoneTasksButton({ count }: { count: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    if (!confirm(`Supprimer définitivement les ${count} action${count > 1 ? 's' : ''} terminée${count > 1 ? 's' : ''} ?`)) return;
    setBusy(true);
    setError(null);
    const res = await fetch('/api/tasks/completed', { method: 'DELETE' }).catch(() => null);
    const body = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) {
      setError(body?.error || 'La suppression a échoué.');
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3">
      <Button size="sm" variant="danger" onClick={handleClick} disabled={busy}>
        {busy ? 'Suppression...' : `Supprimer les ${count} action${count > 1 ? 's' : ''} terminée${count > 1 ? 's' : ''}`}
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}
