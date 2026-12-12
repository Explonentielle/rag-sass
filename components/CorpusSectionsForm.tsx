'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { ALL_KNOWLEDGE_SECTIONS, SECTION_LABELS, type KnowledgeSection } from '@/lib/ai/corpusModels';

// Sections de l'onglet Connaissances (roadmap V2 P6.3) : celles du type par
// défaut, ou une liste choisie. Les autres restent derrière « Afficher tous les
// réglages ». Rien n'est supprimé en décochant.
export default function CorpusSectionsForm({
  chatbotId,
  initialSections,
  typeSections,
  isPublic,
}: {
  chatbotId: string;
  initialSections: KnowledgeSection[];
  typeSections: KnowledgeSection[];
  isPublic: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<KnowledgeSection>>(new Set(initialSections));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(sections: KnowledgeSection[] | null) {
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/chatbots/${chatbotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sections }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setMessage({ ok: false, text: (await res?.json().catch(() => null))?.error ?? 'Les sections n’ont pas pu être enregistrées.' });
      return;
    }
    if (sections === null) setSelected(new Set(typeSections));
    setMessage({ ok: true, text: 'Enregistré.' });
    router.refresh();
  }

  const toggle = (s: KnowledgeSection) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {ALL_KNOWLEDGE_SECTIONS.map((s) => {
          const disabled = s === 'vocal' && isPublic;
          return (
            <label key={s} className={`flex items-start gap-2 text-sm ${disabled ? 'text-slate-500' : 'text-slate-700'}`}>
              <input
                type="checkbox"
                checked={selected.has(s) && !disabled}
                disabled={disabled}
                onChange={() => toggle(s)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
              />
              <span>
                {SECTION_LABELS[s]}
                {disabled && <span className="block text-xs">Jamais sur un corpus public.</span>}
              </span>
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" disabled={busy} onClick={() => save(ALL_KNOWLEDGE_SECTIONS.filter((s) => selected.has(s)))}>
          {busy ? 'Enregistrement...' : 'Enregistrer'}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => save(null)}>
          Revenir aux sections du type
        </Button>
        {message && <span className={`text-sm ${message.ok ? 'text-success-600' : 'text-danger-600'}`}>{message.text}</span>}
      </div>
    </div>
  );
}
