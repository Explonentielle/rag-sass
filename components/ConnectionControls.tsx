'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Toggle from '@/components/Toggle';
import { describeFailedResponse } from '@/lib/userErrors';
import { PROVIDER_PERMISSIONS, normalizePermissions } from '@/lib/connectors/connectorPermissions';
import type { ConnectionProvider, ConnectorPermission } from '@/types/database';
import { useConfirm } from '@/components/ui/ConfirmDialog';

// Connexion d'un compte externe et choix de ses droits (docs/roadmap.md item
// 83). Retirer un droit s'applique tout de suite ; en ajouter un repasse par
// l'écran d'autorisation du fournisseur.
export default function ConnectionControls({
  provider,
  granted,
  accountLabel,
  canManage,
}: {
  provider: ConnectionProvider;
  /** Droits autorisés pour le compte connecté (vide si aucun compte). */
  granted: ConnectorPermission[];
  /** Compte connecté, null si aucun. */
  accountLabel: string | null;
  canManage: boolean;
}) {
  const confirm = useConfirm();
  const router = useRouter();
  const options = PROVIDER_PERMISSIONS[provider];
  const connected = accountLabel !== null;
  const [selected, setSelected] = useState<ConnectorPermission[]>(
    connected ? granted : options.filter((o) => o.id === 'files_read' || o.id === 'calendar_read').map((o) => o.id)
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalized = normalizePermissions(provider, selected);
  const adds = normalized.filter((p) => !granted.includes(p));
  const removes = granted.filter((p) => !normalized.includes(p));
  const changed = adds.length > 0 || removes.length > 0;

  function toggle(permission: ConnectorPermission, on: boolean) {
    setError(null);
    setSelected((current) => {
      const next = on ? [...current, permission] : current.filter((p) => p !== permission);
      // Pas de rendez-vous sans consulter les disponibilités.
      if (!on && permission === 'calendar_read') return next.filter((p) => p !== 'calendar_write');
      return normalizePermissions(provider, next);
    });
  }

  async function apply() {
    if (normalized.length === 0) {
      setError(connected ? 'Gardez au moins un droit, ou déconnectez le compte.' : 'Choisissez au moins un droit.');
      return;
    }
    if (!connected || adds.length > 0) {
      window.location.href = `/api/connectors/${provider}/start?permissions=${normalized.join(',')}`;
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/connectors/${provider}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: normalized }),
      });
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

  async function disconnect() {
    if (
      !(await confirm({ title: 'Déconnecter ce compte ?', message: 'Les documents déjà importés restent dans vos corpus mais ne sont plus mis à jour, et l’agenda n’est plus utilisé.', confirmLabel: 'Déconnecter', tone: 'danger' }))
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
      <div className="space-y-1 text-xs text-slate-500">
        <p>{connected ? `Connecté : ${accountLabel}` : 'Un administrateur de votre organisation peut le connecter.'}</p>
        {connected && (
          <p>Autorisé : {options.filter((o) => granted.includes(o.id)).map((o) => o.label.toLowerCase()).join(', ') || 'rien'}.</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {connected && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="min-w-0 truncate text-sm text-slate-700">
            Connecté : <span className="font-medium">{accountLabel}</span>
          </span>
          <button
            type="button"
            onClick={() => void disconnect()}
            disabled={busy}
            className="text-sm font-medium text-danger-700 hover:text-danger-800 disabled:opacity-60"
          >
            Déconnecter
          </button>
        </div>
      )}

      <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">Droits</legend>
        {options.map((option) => (
          <Toggle
            key={option.id}
            id={`perm-${provider}-${option.id}`}
            label={option.label}
            description={option.description}
            checked={normalized.includes(option.id)}
            disabled={busy}
            onChange={(on) => toggle(option.id, on)}
          />
        ))}
      </fieldset>

      {(!connected || changed) && (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => void apply()}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {!connected ? 'Connecter' : adds.length > 0 ? 'Autoriser les nouveaux droits' : 'Enregistrer les droits'}
          </button>
          {connected && adds.length > 0 && (
            <p className="text-xs text-slate-500">Vous allez confirmer les nouveaux droits sur l’écran du fournisseur.</p>
          )}
        </div>
      )}
      {error && <p className="text-xs text-danger-600">{error}</p>}
    </div>
  );
}
