'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { describeFailedResponse } from '@/lib/userErrors';

// Connexion ou déconnexion du compte Google de l'organisation.
export default function GoogleConnectionControls({
  accountEmail,
  canManage,
}: {
  accountEmail: string | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function disconnect() {
    if (!confirm('Déconnecter le compte Google ? Les fichiers déjà importés restent dans vos corpus mais ne seront plus mis à jour.')) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/connectors/google', { method: 'DELETE' });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setBusy(false);
    }
  }

  if (!canManage) {
    return (
      <p className="text-xs text-slate-500">
        {accountEmail ? `Connecté : ${accountEmail}` : 'Un administrateur de votre organisation peut le connecter.'}
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {accountEmail ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-slate-700">
            Connecté : <span className="font-medium">{accountEmail}</span>
          </span>
          <button
            type="button"
            onClick={() => void disconnect()}
            disabled={busy}
            className="text-sm font-medium text-red-700 hover:text-red-800 disabled:opacity-60"
          >
            Déconnecter
          </button>
        </div>
      ) : (
        <a
          href="/api/connectors/google/start"
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Connecter un compte Google
        </a>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
