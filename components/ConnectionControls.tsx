'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { describeFailedResponse } from '@/lib/userErrors';

// Connexion ou déconnexion d'un compte externe pour l'organisation. Un même
// compte peut servir à plusieurs connecteurs (Google Drive et Google Agenda) :
// « Autoriser » ajoute les droits manquants sans déconnecter.
export default function ConnectionControls({
  provider,
  features,
  accountLabel,
  hasFeature,
  canManage,
}: {
  provider: string;
  features: string[];
  /** Compte connecté, null si aucun. */
  accountLabel: string | null;
  /** Le compte connecté couvre déjà les droits de ce connecteur. */
  hasFeature: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startHref = `/api/connectors/${provider}/start?features=${features.join(',')}`;

  async function disconnect() {
    if (
      !confirm(
        'Déconnecter ce compte ? Les documents déjà importés restent dans vos corpus mais ne sont plus mis à jour, et l’agenda n’est plus consulté.'
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/connectors/${provider}`, { method: 'DELETE' });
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
        {accountLabel && hasFeature
          ? `Connecté : ${accountLabel}`
          : 'Un administrateur de votre organisation peut le connecter.'}
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {accountLabel && hasFeature ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm text-slate-700">
            Connecté : <span className="font-medium">{accountLabel}</span>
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
          href={startHref}
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          {accountLabel ? `Autoriser avec ${accountLabel}` : 'Connecter'}
        </a>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
