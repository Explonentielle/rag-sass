'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { describeFailedResponse } from '@/lib/userErrors';
import type { CorpusVisibility } from '@/lib/chat/corpusVisibility';
import { useConfirm } from '@/components/ui/ConfirmDialog';

const OPTIONS: { value: CorpusVisibility; title: string; body: string }[] = [
  {
    value: 'private',
    title: 'Privé',
    body: "Réservé aux membres de votre organisation. Idéal pour des documents internes et des enregistrements vocaux.",
  },
  {
    value: 'public',
    title: 'Public',
    body: 'Peut être publié sur votre site sous forme de widget. Ses documents deviennent consultables par vos visiteurs.',
  },
];

// Bascule public/privé d'un corpus. Le serveur refuse le passage en public
// si le corpus contient des données internes (réunions, pièces analysées).
export default function VisibilitySwitch({
  chatbotId,
  initialValue,
}: {
  chatbotId: string;
  initialValue: CorpusVisibility;
}) {
  const confirm = useConfirm();
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(next: CorpusVisibility) {
    if (next === value || saving) return;
    const message =
      next === 'public'
        ? 'Le widget ne sera pas mis en ligne tout de suite : vous le ferez depuis l’onglet Installer, une fois l’adresse de votre site indiquée.'
        : 'Son widget sera immédiatement retiré des sites où il est intégré.';
    if (!(await confirm({ title: next === 'public' ? 'Passer ce corpus en public ?' : 'Passer ce corpus en privé ?', message, confirmLabel: next === 'public' ? 'Passer en public' : 'Passer en privé' }))) return;

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visibility: next }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      setValue(next);
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Visibilité du corpus" className="grid gap-3 sm:grid-cols-2">
        {OPTIONS.map((o) => {
          const selected = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={saving}
              onClick={() => void choose(o.value)}
              className={`rounded-xl border-2 p-4 text-left transition disabled:opacity-60 ${
                selected ? 'border-slate-900 bg-white' : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <span className="flex items-center gap-2 font-medium text-slate-900">
                <span
                  aria-hidden
                  className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${
                    selected ? 'border-slate-900' : 'border-slate-300'
                  }`}
                >
                  {selected && <span className="h-2 w-2 rounded-full bg-slate-900" />}
                </span>
                {o.title}
              </span>
              <span className="mt-1 block text-sm text-slate-500">{o.body}</span>
            </button>
          );
        })}
      </div>
      {error && <p className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}
