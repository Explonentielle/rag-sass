'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import ChatWidget from '@/components/ChatWidget';
import VoiceRecordingStatus from '@/components/VoiceRecordingStatus';
import { useDictation } from '@/components/useDictation';
import type { PublicWidgetConfig } from '@/lib/chat/publicWidgetConfig';
import { DEMO_DESCRIPTION_MAX, DEMO_DESCRIPTION_MIN, DEMO_DICTATION_MS } from '@/lib/landing/customDemoRules';
import { describeFailedResponse } from '@/lib/userErrors';

interface Demo {
  chatbotId: string;
  companyName: string;
  products: string[];
  criteria: string[];
  config: PublicWidgetConfig;
}

const EXAMPLES = [
  'Je suis fleuriste : bouquets, plantes et compositions pour mariages.',
  'Je vends des pièces détachées pour vélos, en boutique et en ligne.',
  'J’ai un institut de beauté : soins du visage, massages et épilation.',
];
// Étapes annoncées selon le temps écoulé : la création se fait en un seul appel.
const STEPS = ['Invention de l’entreprise et de ses produits…', 'Rédaction des fiches et des informations pratiques…', 'Préparation de l’assistant…'];
const STEP_MS = 15_000;

// Démo « Décrivez votre métier » (roadmap V2 P2.5).
export default function CustomDemo() {
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState<Demo | null>(null);
  const dictation = useDictation(
    (spoken) => setDescription((d) => `${d.trim()} ${spoken}`.trim().slice(0, DEMO_DESCRIPTION_MAX)),
    { url: '/api/public-demo/transcribe', maxMs: DEMO_DICTATION_MS }
  );

  useEffect(() => {
    if (!creating) return;
    setStep(0);
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), STEP_MS);
    return () => clearInterval(timer);
  }, [creating]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await fetch('/api/public-demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description }),
      });
      if (!res.ok) setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
      else setDemo(await res.json());
    } catch {
      setError('La création a échoué. Vérifiez votre connexion et réessayez.');
    } finally {
      setCreating(false);
    }
  }

  const busy = creating || dictation.recording || dictation.transcribing;

  return (
    <section aria-labelledby="demo-metier" className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 shadow-float sm:p-8">
      <h2 id="demo-metier" className="font-display text-2xl font-bold tracking-[-0.02em]">
        Et pour votre métier ?
      </h2>
      <p className="mt-1 max-w-3xl text-slate-600">
        Décrivez votre activité : un catalogue fictif et son assistant sont créés pour vous, à essayer tout de suite.
      </p>

      {!demo && (
        <form onSubmit={create} className="mt-5">
          <label htmlFor="demo-description" className="text-sm font-semibold">
            Que vendez-vous, et à qui ?
          </label>
          <textarea
            id="demo-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={DEMO_DESCRIPTION_MAX}
            rows={3}
            disabled={creating}
            placeholder={EXAMPLES[0]}
            className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                disabled={busy}
                onClick={() => setDescription(example)}
                className="rounded-full border border-slate-200 px-3 py-1.5 text-left text-xs text-slate-600 hover:border-slate-900 hover:text-slate-900 disabled:opacity-50"
              >
                {example}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy || description.trim().length < DEMO_DESCRIPTION_MIN}
              className="h-12 rounded-xl bg-slate-900 px-5 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {creating ? 'Création en cours…' : 'Créer ma démo'}
            </button>
            <button
              type="button"
              onClick={() => void dictation.toggle()}
              disabled={creating || dictation.transcribing}
              aria-pressed={dictation.recording}
              className="h-12 rounded-xl border border-slate-300 px-5 font-semibold hover:border-slate-900 disabled:opacity-50"
            >
              {dictation.recording ? 'Arrêter la dictée' : dictation.transcribing ? 'Transcription…' : 'Dicter'}
            </button>
            {dictation.recording && <VoiceRecordingStatus stream={dictation.stream} startedAt={dictation.startedAt} />}
          </div>
          <p role="status" className="mt-3 text-sm text-slate-600">
            {creating ? `${STEPS[step]} Restez sur cette page.` : ''}
          </p>
          {(error || dictation.error) && (
            <p role="alert" className="mt-2 text-sm font-semibold text-red-700">
              {error || dictation.error}
            </p>
          )}
          <p className="mt-3 text-xs text-slate-500">
            N’indiquez aucune donnée personnelle. La démo et ses conversations sont effacées automatiquement sous 48 heures.
          </p>
        </form>
      )}

      {demo && (
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div>
            <p className="font-display text-xl font-bold">{demo.companyName}</p>
            <p className="mt-1 text-sm text-slate-600">
              Entreprise, produits et prix inventés pour la démonstration. Effacée automatiquement sous 48 heures.
            </p>
            {demo.criteria.length > 0 && (
              <p className="mt-4 text-sm">
                <span className="font-semibold">Critères compris : </span>
                {demo.criteria.join(', ')}
              </p>
            )}
            <p className="mt-4 text-sm font-semibold">{demo.products.length} fiches créées</p>
            <ul className="mt-2 max-h-64 list-disc overflow-y-auto pl-5 text-sm text-slate-600">
              {demo.products.map((p, i) => (
                <li key={`${i}-${p}`}>{p}</li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/signup" className="inline-flex h-12 items-center rounded-xl bg-slate-900 px-5 font-semibold text-white hover:bg-slate-800">
                Faire pareil avec mon catalogue
              </Link>
              <button
                type="button"
                onClick={() => setDemo(null)}
                className="h-12 rounded-xl border border-slate-300 px-5 font-semibold hover:border-slate-900"
              >
                Essayer un autre métier
              </button>
            </div>
          </div>
          <div className="order-first flex h-[40rem] flex-col lg:order-none">
            <ChatWidget
              key={demo.chatbotId}
              chatbotId={demo.chatbotId}
              apiEndpoint="/api/public-chat"
              placeholder="Posez votre question..."
              className="h-full rounded-2xl border border-slate-200 bg-white shadow-float"
              showLoadingSteps={demo.config.showLoadingSteps}
              appearance={demo.config.appearance}
              allowNewConversation
            />
          </div>
        </div>
      )}
    </section>
  );
}
