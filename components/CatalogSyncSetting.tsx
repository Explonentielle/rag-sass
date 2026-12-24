'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { SYNC_FAILURES_BEFORE_PAUSE, describeLastSync, type LastSyncJob } from '@/lib/catalog/catalogSyncText';
import type { CatalogSyncFrequency } from '@/types/database';
import { InfoTip } from '@/components/ui/InfoTip';

const LABELS: Record<CatalogSyncFrequency, string> = { off: 'Désactivée', daily: 'Tous les jours' };

/** Mise à jour automatique d'un catalogue importé par son adresse (roadmap V2 P3.26). */
export default function CatalogSyncSetting({
  chatbotId,
  source,
  lastSync,
  lastImportFromFile,
}: {
  chatbotId: string;
  /** null : aucun catalogue importé par adresse dans ce corpus. */
  source: { host: string; frequency: CatalogSyncFrequency; paused: boolean } | null;
  lastSync: LastSyncJob | null;
  /** Le dernier import terminé vient d'un fichier envoyé depuis l'ordinateur. */
  lastImportFromFile: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState<CatalogSyncFrequency>(source?.frequency ?? 'off');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!source || lastImportFromFile) {
    return (
      <p className="max-w-3xl text-sm text-slate-600">
        {source
          ? 'Le dernier import vient d’un fichier envoyé depuis l’ordinateur : seule une adresse peut être relue automatiquement. La mise à jour automatique reprendra après un nouvel import par l’adresse du flux.'
          : 'Mise à jour automatique : seule une adresse peut être relue chaque jour. Un fichier envoyé depuis l’ordinateur n’est lu qu’une fois ; importez votre catalogue par l’adresse de son flux pour le tenir à jour sans rien faire.'}
      </p>
    );
  }

  async function save(next: CatalogSyncFrequency) {
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/chatbots/${chatbotId}/catalog-sync`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ frequency: next }),
    });
    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Erreur lors de la mise à jour.');
      return;
    }
    setValue(next);
    router.refresh();
  }

  const paused = value === 'daily' && source.paused;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-start">
      <span className="flex-1 space-y-1">
        <span className="flex items-center text-sm font-medium text-slate-900">
          Mettre à jour le catalogue automatiquement
          <InfoTip label="Mettre à jour le catalogue automatiquement">
            Chaque jour, Corpus.ai relit votre catalogue à son adresse et ne change que les produits nouveaux ou modifiés : un
            prix qui baisse, un produit épuisé. Vos critères de recherche ne bougent pas. Après 3 échecs de suite (site
            indisponible), la mise à jour se met en pause et vous êtes prévenu par email.
          </InfoTip>
        </span>
        <span className="block text-xs text-slate-500">Chaque jour, depuis {source.host}, avec les options de votre dernier import.</span>
        {value === 'daily' && (
          <span className="block text-xs text-slate-700">Dernière mise à jour automatique : {describeLastSync(lastSync)}</span>
        )}
        {paused && (
          <span className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-danger-600">
              En pause après {SYNC_FAILURES_BEFORE_PAUSE} échecs consécutifs. Vérifiez l’adresse du flux, puis relancez.
            </span>
            <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => save('daily')}>
              Relancer
            </Button>
          </span>
        )}
        {error && <span className="block text-xs text-danger-600">{error}</span>}
      </span>
      <select
        value={value}
        disabled={saving}
        onChange={(e) => save(e.target.value as CatalogSyncFrequency)}
        aria-label="Mise à jour automatique du catalogue"
        className="w-full flex-shrink-0 rounded-lg border border-slate-400 bg-white px-2 py-1.5 sm:w-auto text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
      >
        {(Object.keys(LABELS) as CatalogSyncFrequency[]).map((frequency) => (
          <option key={frequency} value={frequency}>
            {LABELS[frequency]}
          </option>
        ))}
      </select>
    </div>
  );
}
