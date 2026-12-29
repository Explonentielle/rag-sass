'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import ChatWidget from '@/components/ChatWidget';
import VoiceRecordingStatus from '@/components/VoiceRecordingStatus';
import { useDictation } from '@/components/useDictation';
import type { PublicWidgetConfig } from '@/lib/chat/publicWidgetConfig';
import { DEMO_CODE_LENGTH, DEMO_CODE_MINUTES, DEMO_DESCRIPTION_MAX, DEMO_DESCRIPTION_MIN, DEMO_DICTATION_MS } from '@/lib/landing/customDemoRules';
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
const HOW = [
  { title: 'Décrivez votre métier', body: 'Une phrase suffit, à l’écrit ou à la voix.' },
  { title: 'Confirmez votre email', body: 'Un code à 6 chiffres vous est envoyé.' },
  { title: 'Posez vos questions', body: 'Votre démo est prête en une minute environ.' },
];
const primary = 'h-12 rounded-lg bg-slate-900 px-5 font-semibold text-white hover:bg-slate-700 disabled:opacity-50';
const quiet = 'min-h-11 rounded-lg px-3 text-base font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50';
const field = 'mt-2 w-full rounded-lg border border-slate-400 bg-white px-4 py-3 text-base focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-200';

type Step = 'describe' | 'email' | 'code';

class DemoError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!res) throw new DemoError(0, 'Vérifiez votre connexion et réessayez.');
  if (!res.ok) throw new DemoError(res.status, describeFailedResponse(res.status, await res.text().catch(() => '')));
  return res.json();
}

// Démo « Décrivez votre métier » (roadmap V2 P2.5), créée une fois l'email vérifié par un code (P6.41).
export default function CustomDemo() {
  const [description, setDescription] = useState('');
  const [step, setStep] = useState<Step>('describe');
  const [email, setEmail] = useState('');
  const [contact, setContact] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  // Laissez-passer d'une adresse vérifiée : la suivante se crée sans nouveau code.
  const [pass, setPass] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [creating, setCreating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState<Demo | null>(null);
  const dictation = useDictation(
    (spoken) => setDescription((d) => `${d.trim()} ${spoken}`.trim().slice(0, DEMO_DESCRIPTION_MAX)),
    { url: '/api/public-demo/transcribe', maxMs: DEMO_DICTATION_MS }
  );

  useEffect(() => {
    if (!creating) return;
    setProgress(0);
    const timer = setInterval(() => setProgress((s) => Math.min(s + 1, STEPS.length - 1)), STEP_MS);
    return () => clearInterval(timer);
  }, [creating]);

  async function create(granted: string) {
    setCreating(true);
    try {
      setDemo(await post<Demo>('/api/public-demo', { description, pass: granted, contact }));
      setStep('describe');
    } catch (err) {
      setError(err instanceof Error ? err.message : null);
      // 401 : laissez-passer périmé, l'adresse est à confirmer de nouveau. Sinon la description est à revoir ou à renvoyer.
      if (err instanceof DemoError && err.status === 401) {
        setPass(null);
        setStep('email');
      } else setStep('describe');
    } finally {
      setCreating(false);
    }
  }

  async function sendCode() {
    setError(null);
    setSending(true);
    try {
      setChallenge((await post<{ challenge: string }>('/api/public-demo/code', { email })).challenge);
      setCode('');
      setStep('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : null);
    } finally {
      setSending(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (step === 'email') return sendCode();
    if (step === 'describe') {
      if (pass) return create(pass);
      return setStep('email');
    }
    setSending(true);
    try {
      const granted = (await post<{ pass: string }>('/api/public-demo/verify', { challenge, code })).pass;
      setPass(granted);
      void create(granted);
    } catch (err) {
      setError(err instanceof Error ? err.message : null);
    } finally {
      setSending(false);
    }
  }

  function goTo(next: Step) {
    setError(null);
    setStep(next);
  }

  const busy = creating || sending || dictation.recording || dictation.transcribing;

  return (
    <section aria-label="Votre démo sur mesure" className="mt-9">
      {!demo && (
        <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-float sm:p-8">
            {step === 'describe' && (
              <>
                <label htmlFor="demo-description" className="text-lg font-semibold">
                  Que vendez-vous, et à qui ?
                </label>
                <textarea
                  id="demo-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={DEMO_DESCRIPTION_MAX}
                  rows={4}
                  disabled={creating}
                  placeholder={EXAMPLES[0]}
                  className={field}
                />
                <p className="mt-4 text-sm text-slate-500">Ou partez d’un exemple :</p>
                <div className="mt-2 flex flex-col items-start gap-2">
                  {EXAMPLES.map((example) => (
                    <button
                      key={example}
                      type="button"
                      disabled={busy}
                      onClick={() => setDescription(example)}
                      className="min-h-11 rounded-[10px] bg-slate-100 px-3.5 py-2.5 text-left text-base leading-snug hover:bg-slate-200 disabled:opacity-50"
                    >
                      {example}
                    </button>
                  ))}
                </div>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={busy || description.trim().length < DEMO_DESCRIPTION_MIN} className={primary}>
                    {creating ? 'Création en cours…' : 'Créer ma démo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void dictation.toggle()}
                    disabled={creating || dictation.transcribing}
                    aria-pressed={dictation.recording}
                    className="h-12 rounded-lg border border-slate-300 px-5 font-semibold hover:border-slate-900 disabled:opacity-50"
                  >
                    {dictation.recording ? 'Arrêter la dictée' : dictation.transcribing ? 'Transcription…' : 'Dicter'}
                  </button>
                  {dictation.recording && <VoiceRecordingStatus stream={dictation.stream} startedAt={dictation.startedAt} />}
                </div>
              </>
            )}

            {step === 'email' && (
              <>
                <label htmlFor="demo-email" className="text-lg font-semibold">
                  Votre adresse email
                </label>
                <p className="mt-1 text-base text-slate-500">Nous y envoyons un code pour ouvrir votre démo.</p>
                <input
                  id="demo-email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.fr"
                  className={field}
                />
                <label className="mt-4 flex cursor-pointer items-start gap-3 text-base leading-6">
                  <input type="checkbox" checked={contact} onChange={(e) => setContact(e.target.checked)} className="mt-0.5 h-5 w-5 flex-shrink-0 accent-slate-900" />
                  J’accepte que Corpus.ai me recontacte à propos de cette démo (facultatif).
                </label>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={busy || !email.trim()} className={primary}>
                    {sending ? 'Envoi…' : 'Recevoir mon code'}
                  </button>
                  <button type="button" onClick={() => goTo('describe')} disabled={busy} className={quiet}>
                    Revoir ma description
                  </button>
                </div>
              </>
            )}

            {step === 'code' && (
              <>
                <label htmlFor="demo-code" className="text-lg font-semibold">
                  Le code reçu par email
                </label>
                <p className="mt-1 break-words text-base text-slate-500">
                  Envoyé à <strong className="font-semibold text-slate-900">{email.trim()}</strong>, valable {DEMO_CODE_MINUTES} minutes. Pensez à
                  regarder dans les indésirables.
                </p>
                <input
                  id="demo-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, DEMO_CODE_LENGTH))}
                  disabled={creating}
                  placeholder="123456"
                  className={`${field} max-w-52 text-2xl font-semibold tracking-[0.2em]`}
                />
                <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <button type="submit" disabled={busy || code.length !== DEMO_CODE_LENGTH} className={primary}>
                    {creating ? 'Création en cours…' : 'Valider et créer ma démo'}
                  </button>
                  <button type="button" onClick={() => void sendCode()} disabled={busy} className={quiet}>
                    Renvoyer un code
                  </button>
                  <button type="button" onClick={() => goTo('email')} disabled={busy} className={quiet}>
                    Changer d’adresse
                  </button>
                </div>
              </>
            )}

            <p role="status" className="mt-3 text-base text-slate-600">
              {creating ? `${STEPS[progress]} Restez sur cette page.` : ''}
            </p>
            {(error || dictation.error) && (
              <p role="alert" className="mt-2 text-base font-semibold text-danger-600">
                {error || dictation.error}
              </p>
            )}
            <p className="mt-4 border-t border-slate-200 pt-4 text-sm text-slate-500">
              {step === 'describe' ? (
                'N’indiquez aucune donnée personnelle dans la description. La démo et ses conversations sont effacées automatiquement sous 48 heures.'
              ) : (
                <>
                  Votre adresse sert à ouvrir la démo. Elle nous est transmise avec votre description ; sans votre accord, nous ne vous
                  relançons pas.{' '}
                  <Link href="/legal/confidentialite" target="_blank" className="underline underline-offset-2 hover:text-slate-900">
                    Confidentialité
                  </Link>
                </>
              )}
            </p>
          </form>
          <ol className="flex flex-col gap-6 lg:pt-8">
            {HOW.map((h, n) => (
              <li key={h.title} className="flex gap-4">
                <span aria-hidden className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100 font-semibold">
                  {n + 1}
                </span>
                <div>
                  <p className="font-semibold leading-6">{h.title}</p>
                  <p className="text-base leading-6 text-slate-500">{h.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {demo && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div>
            <p className="text-2xl font-semibold tracking-[-0.01em]">{demo.companyName}</p>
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
              <Link href="/signup" className="inline-flex h-12 items-center rounded-lg bg-slate-900 px-5 font-semibold text-white hover:bg-slate-700">
                Faire pareil avec mon catalogue
              </Link>
              <button
                type="button"
                onClick={() => setDemo(null)}
                className="h-12 rounded-lg border border-slate-300 px-5 font-semibold hover:border-slate-900"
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
