'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';

export default function AiIndexingToggle({
  chatbotId,
  initialValue,
  allowed,
}: {
  chatbotId: string;
  initialValue: boolean;
  // Whether the org's plan entitles it to this feature (lib/billing/plans.ts
  // AI_INDEXING_ALLOWED_PLANS) — re-checked server-side on save regardless,
  // this only controls what the checkbox looks like.
  allowed: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(checked: boolean) {
    setSaving(true);
    setError(null);

    const res = await fetch(`/api/chatbots/${chatbotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ useAiIndexing: checked }),
    });

    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Erreur lors de la mise à jour.');
      return;
    }
    setValue(checked);
    router.refresh();
  }

  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <input
        type="checkbox"
        checked={value}
        disabled={saving || !allowed}
        onChange={(e) => handleChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500 disabled:opacity-50"
      />
      <span className="flex-1">
        <span className="flex items-center gap-2">
          <span className="flex items-center text-sm font-medium text-slate-900">
            Lecture approfondie par l’IA
            <InfoTip label="Lecture approfondie par l’IA">
              Pour des documents mal mis en page : scans, PDF désordonnés, pages pleines de menus. L’IA les remet au propre
              avant de les ranger, pour des réponses plus justes. Coût : environ 0,5 crédit pour un document de 10 pages,
              contre presque rien sinon. Inutile pour un catalogue ou des centaines de documents.
            </InfoTip>
          </span>
          <Badge tone="blue">Premium</Badge>
        </span>
        {/* Coût mesuré le 2026-12-08 : 174,6 crédits pour 330 documents (docs/roadmap.md item 105). */}
        <span className="block text-xs text-slate-500">
          Pour des documents mal mis en page. Coûte environ 0,5 crédit par document de 10 pages.
        </span>
        {!allowed && (
          <span className="mt-1 block text-xs text-brass-700">
            Nécessite le palier PME ou Métier (Paramètres → Organisation).
          </span>
        )}
        {error && <span className="mt-1 block text-xs text-danger-600">{error}</span>}
      </span>
    </div>
  );
}
