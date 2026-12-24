'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SOURCE_REFRESH_LABELS, isSourceRefreshFrequency } from '@/lib/connectors/sourceRefreshRules';
import type { SourceRefreshFrequency } from '@/types/database';
import { InfoTip } from '@/components/ui/InfoTip';

export default function SourceRefreshSelect({
  chatbotId,
  initialValue,
}: {
  chatbotId: string;
  initialValue: SourceRefreshFrequency;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(next: string) {
    if (!isSourceRefreshFrequency(next)) return;
    setSaving(true);
    setError(null);

    const res = await fetch(`/api/chatbots/${chatbotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceRefresh: next }),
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

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-start">
      <span className="flex-1">
        <span className="flex items-center text-sm font-medium text-slate-900">
          Mise à jour automatique des pages web
          <InfoTip label="Mise à jour automatique des pages web">
            Exemple : vous changez vos horaires sur votre site. Avec une mise à jour chaque semaine, l’assistant les connaît
            au plus tard 7 jours après, sans rien refaire. Si votre site ne répond pas ce jour-là, l’ancienne version est
            gardée. Les fichiers envoyés (PDF, Word…) ne sont pas concernés.
          </InfoTip>
        </span>
        <span className="block text-xs text-slate-500">L’assistant relit vos pages et prend en compte ce qui a changé.</span>
        {error && <span className="mt-1 block text-xs text-danger-600">{error}</span>}
      </span>
      <select
        value={value}
        disabled={saving}
        onChange={(e) => handleChange(e.target.value)}
        aria-label="Fréquence de mise à jour des pages web"
        className="w-full flex-shrink-0 rounded-lg border border-slate-400 bg-white px-2 py-1.5 sm:w-auto text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
      >
        {(Object.keys(SOURCE_REFRESH_LABELS) as SourceRefreshFrequency[]).map((frequency) => (
          <option key={frequency} value={frequency}>
            {SOURCE_REFRESH_LABELS[frequency]}
          </option>
        ))}
      </select>
    </div>
  );
}
