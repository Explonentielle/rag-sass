'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CORPUS_MODELS } from '@/lib/ai/corpusModels';
import type { CorpusTypeId } from '@/types/database';

// Type d'un corpus existant (roadmap V2 P6.1) : ne change que ce que sa page
// affiche, jamais ses documents ni sa visibilité.
const CHOICES = CORPUS_MODELS.filter((m) => m.id !== 'analyse');

export default function CorpusTypeSelect({ chatbotId, initialValue }: { chatbotId: string; initialValue: CorpusTypeId }) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);

  async function change(next: CorpusTypeId) {
    const previous = value;
    setValue(next);
    setError(null);
    const res = await fetch(`/api/chatbots/${chatbotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ corpusType: next }),
    }).catch(() => null);
    if (!res?.ok) {
      setValue(previous);
      setError((await res?.json().catch(() => null))?.error ?? 'Le type n’a pas pu être changé.');
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <select
        value={value}
        onChange={(e) => change(e.target.value as CorpusTypeId)}
        aria-label="Type de corpus"
        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
      >
        {CHOICES.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
      {error && <span className="text-xs text-danger-600">{error}</span>}
    </div>
  );
}
