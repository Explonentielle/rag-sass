'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ANSWER_PROFILES, answerProfile, SORT_OPTIONS, THINK_OPTIONS, type AnswerSteps } from '@/lib/chat/answerSteps';

function StepChoice<T extends string>({ title, detail, name, options, value, disabled, onChange }: {
  title: string;
  detail: string;
  name: string;
  options: { value: T; label: string; hint: string }[];
  value: T;
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="border-t border-slate-200 py-4" disabled={disabled}>
      <legend className="float-left w-full text-sm font-semibold text-slate-900">{title}</legend>
      <p className="clear-both text-sm text-slate-600">{detail}</p>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2 text-sm text-slate-900">
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} className="h-4 w-4 border-slate-300 text-brand-700 focus:ring-brand-500" />
            {o.label}
          </label>
        ))}
      </div>
      <p className="mt-2 text-sm text-slate-600">{options.find((o) => o.value === value)?.hint}</p>
    </fieldset>
  );
}

/** Profil de réponse et détail de chaque étape d'IA (roadmap V2 P3.36) ; chaque choix est enregistré aussitôt. */
export default function AnswerStepsForm({ chatbotId, initialSteps, testLabel }: { chatbotId: string; initialSteps: AnswerSteps; testLabel: string }) {
  const router = useRouter();
  const [steps, setSteps] = useState(initialSteps);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  const profile = answerProfile(steps);

  async function save(next: AnswerSteps) {
    const previous = steps;
    setSteps(next);
    setState('saving');
    setError(null);
    const res = await fetch(`/api/chatbots/${chatbotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answerSteps: next }),
    }).catch(() => null);
    if (!res?.ok) {
      setSteps(previous);
      setState('idle');
      setError((await res?.json().catch(() => null))?.error ?? 'Le réglage n’a pas été enregistré. Réessayez.');
      return;
    }
    setState('saved');
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <fieldset disabled={state === 'saving'} className="grid gap-3 sm:grid-cols-3">
        <legend className="sr-only">Profil de réponse</legend>
        {ANSWER_PROFILES.map((p) => (
          <label key={p.id} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${profile === p.id ? 'border-slate-900 bg-slate-50' : 'border-slate-300 hover:border-slate-500'}`}>
            <input type="radio" name={`profil-${chatbotId}`} checked={profile === p.id} onChange={() => save(p.steps)} className="mt-1 h-4 w-4 border-slate-300 text-brand-700 focus:ring-brand-500" />
            <span>
              <span className="block font-semibold text-slate-900">{p.label}</span>
              <span className="mt-0.5 block text-sm text-slate-600">{p.description}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <p role="status" className="text-sm text-slate-600">
        {state === 'saving' ? 'Enregistrement…' : state === 'saved' ? 'Enregistré, y compris pour le widget en ligne. ' : profile === null ? 'Réglage personnalisé. ' : ''}
        {state !== 'saving' && (
          <Link href={`/dashboard/chatbots/${chatbotId}?tab=utiliser`} className="font-semibold text-brand-700 hover:text-brand-800">
            {testLabel}
          </Link>
        )}
      </p>
      {error && <p role="alert" className="text-sm text-danger-600">{error}</p>}

      <details open={profile === null} className="rounded-2xl border border-slate-200 px-5 py-4">
        <summary className="cursor-pointer select-none font-semibold text-slate-900">Régler chaque étape</summary>
        <div className="mt-4">
          <div className="border-t border-slate-200 py-4">
            <p className="text-sm font-semibold text-slate-900">1. Comprendre la question</p>
            <p className="text-sm text-slate-600">
              Lit les critères (taille, prix, couleur), corrige les fautes et relie la question à ce qui a déjà été dit. Toujours active : sans elle,
              « et en bleu ? » ne trouverait rien.
            </p>
          </div>
          <StepChoice title="2. Trier les résultats" detail="Entre la recherche dans vos contenus et la réponse." name={`tri-${chatbotId}`} options={SORT_OPTIONS} value={steps.sort} disabled={state === 'saving'} onChange={(sort) => save({ ...steps, sort })} />
          <StepChoice title="3. Réfléchir avant de répondre" detail="Avant d’écrire le premier mot." name={`reflexion-${chatbotId}`} options={THINK_OPTIONS} value={steps.think} disabled={state === 'saving'} onChange={(think) => save({ ...steps, think })} />
        </div>
      </details>
    </div>
  );
}
