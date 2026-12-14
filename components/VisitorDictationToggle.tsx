'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MAX_VISITOR_DICTATION_SECONDS, VISITOR_DAILY_DICTATION_LIMIT } from '@/lib/chat/dictationRules';
import { DICTATION_CREDITS_PER_MINUTE, formatCredits } from '@/lib/billing/credits';

export default function VisitorDictationToggle({ chatbotId, initialValue }: { chatbotId: string; initialValue: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(checked: boolean) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allowVisitorDictation: checked }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || 'Erreur lors de la mise à jour.');
        return;
      }
      setValue(checked);
      router.refresh();
    } catch {
      setError('Erreur réseau. Réessayez.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <input
        type="checkbox"
        checked={value}
        disabled={saving}
        onChange={(e) => handleChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500 disabled:opacity-50"
      />
      <span className="flex-1">
        <span className="block text-sm font-medium text-slate-900">Autoriser les visiteurs à dicter leur question</span>
        <span className="block text-xs text-slate-500">
          Un bouton micro apparaît dans le widget. La voix est transcrite en texte, que le visiteur relit avant
          d&apos;envoyer ; l&apos;enregistrement n&apos;est pas conservé. {MAX_VISITOR_DICTATION_SECONDS} secondes au plus
          par dictée, {VISITOR_DAILY_DICTATION_LIMIT} dictées par visiteur et par jour. Décompté sur vos crédits :
          environ {formatCredits(DICTATION_CREDITS_PER_MINUTE)} crédit par minute dictée.
        </span>
        {error && <span className="mt-1 block text-xs text-danger-600">{error}</span>}
      </span>
    </label>
  );
}
