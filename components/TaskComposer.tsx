'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import TaskFields, { draftFromInput, draftToPayload, emptyDraft, type TaskDraft } from '@/components/TaskFields';
import { MicIcon, RecordingIcon } from '@/components/taskIcons';
import { useDictation } from '@/components/useDictation';
import VoiceRecordingStatus from '@/components/VoiceRecordingStatus';
import { describeFailedResponse } from '@/lib/userErrors';
import { normalizeTaskInputs, TASK_TEXT_MAX } from '@/lib/tasks/taskInput';

// Exemples affichés sous le champ : des situations de travail réalistes,
// sans nom de personne.
const EXAMPLES = [
  'Relancer le fournisseur pour la livraison de jeudi, rappel la veille',
  'Préparer le bilan trimestriel avant le 15 à 17h, priorité haute',
  'Renouveler l’assurance du local avant la fin du mois',
];

// Ajout de tâches en langage naturel, écrit ou dicté. Le texte est analysé en
// tâches proposées (titre, échéance, rappel, priorité) que l'utilisateur
// relit avant d'enregistrer.
export default function TaskComposer() {
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<TaskDraft[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Ce que le modèle a compris, et sa question quand la demande est ambiguë.
  const [understood, setUnderstood] = useState<string | null>(null);
  const [question, setQuestion] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exampleIndex, setExampleIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setExampleIndex((i) => (i + 1) % EXAMPLES.length), 7000);
    return () => clearInterval(id);
  }, []);

  const dictation = useDictation((spoken) => {
    const combined = text.trim() ? `${text.trim()} ${spoken}` : spoken;
    setText(combined);
    void analyze(combined);
  });

  // Le champ grandit avec le texte, jusqu'à une hauteur raisonnable.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  async function analyze(source: string) {
    const value = source.trim();
    if (!value) return;
    setError(null);
    setNotice(null);
    setUnderstood(null);
    setQuestion(null);
    setAnalyzing(true);
    try {
      const res = await fetch('/api/tasks/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: value }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      const body = await res.json();
      const tasks = normalizeTaskInputs(body.tasks);
      setUnderstood(typeof body.understood === 'string' ? body.understood : null);
      setQuestion(typeof body.question === 'string' ? body.question : null);
      if (tasks.length > 0) {
        setDrafts(tasks.map(draftFromInput));
      } else {
        // Rien de reconnu, ou analyse indisponible : le texte devient le
        // titre, à compléter à la main.
        setDrafts([emptyDraft(value.slice(0, 200))]);
        setNotice(
          body.fallback
            ? "L'analyse automatique est momentanément indisponible : complétez l'échéance si besoin."
            : 'Aucune échéance repérée : ajoutez-en une si besoin.'
        );
      }
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setAnalyzing(false);
    }
  }

  function reset() {
    setText('');
    backToText();
    dictation.clearError();
  }

  // Revient à la saisie en gardant le texte, pour préciser la demande puis la
  // relancer.
  function backToText() {
    setDrafts(null);
    setNotice(null);
    setUnderstood(null);
    setQuestion(null);
    setError(null);
  }

  async function save() {
    if (!drafts) return;
    const payload = drafts.map(draftToPayload);
    if (payload.some((t) => !t.title)) {
      setError('Chaque action doit avoir un titre.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks: payload }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      reset();
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setSaving(false);
    }
  }

  const busy = analyzing || saving || dictation.transcribing;
  const shownError = error ?? dictation.error;

  if (drafts !== null) {
    return (
      <section aria-label="Actions à enregistrer" className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {drafts.length > 1 ? `${drafts.length} actions à vérifier` : 'Action à vérifier'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {notice ?? 'Ajustez si besoin, puis enregistrez.'}
            </p>
          </div>
        </div>
        {(understood || question) && (
          <div className="space-y-2 border-b border-slate-100 px-5 py-3 text-sm">
            {understood && (
              <p className="text-slate-700">
                <span className="font-medium text-slate-900">Compris&nbsp;:</span> {understood}
              </p>
            )}
            {question && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
                <p className="min-w-0">{question}</p>
                <button
                  type="button"
                  onClick={backToText}
                  disabled={saving}
                  className="flex-shrink-0 text-xs font-medium text-amber-900 underline-offset-2 hover:underline disabled:opacity-50"
                >
                  Préciser ma demande
                </button>
              </div>
            )}
          </div>
        )}
        <ol className="divide-y divide-slate-100">
          {drafts.map((draft, i) => (
            <li key={i} className="px-5 py-4">
              <div className="flex items-start gap-3">
                {drafts.length > 1 && (
                  <span className="mt-2 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">
                    {i + 1}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <TaskFields
                    idPrefix={`new-task-${i}`}
                    value={draft}
                    disabled={saving}
                    onChange={(next) => setDrafts(drafts.map((d, j) => (j === i ? next : d)))}
                  />
                </div>
                {drafts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDrafts(drafts.filter((_, j) => j !== i))}
                    disabled={saving}
                    className="mt-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
                  >
                    Retirer
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
          {shownError && <p className="mr-auto text-sm text-red-600">{shownError}</p>}
          <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={saving}>
            Annuler
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={backToText} disabled={saving}>
            Modifier ma demande
          </Button>
          <Button type="button" size="sm" onClick={() => void save()} disabled={saving}>
            {saving ? 'Enregistrement…' : drafts.length > 1 ? `Enregistrer les ${drafts.length} actions` : 'Enregistrer l’action'}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Ajouter une action" className="space-y-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void analyze(text);
        }}
        className={`flex items-end gap-2 rounded-xl border bg-white p-2 shadow-sm transition focus-within:border-brand-500 focus-within:ring-1 focus-within:ring-brand-500 ${
          dictation.recording ? 'border-brand-500 ring-1 ring-brand-500' : 'border-slate-200'
        }`}
      >
        <label htmlFor="task-composer-text" className="sr-only">
          Décrivez une ou plusieurs actions
        </label>
        {dictation.recording && (
          <div className="flex min-h-[2.5rem] min-w-0 flex-1 items-center px-2">
            <VoiceRecordingStatus stream={dictation.stream} startedAt={dictation.startedAt} />
          </div>
        )}
        <textarea
          id="task-composer-text"
          ref={textareaRef}
          value={text}
          rows={1}
          maxLength={TASK_TEXT_MAX}
          disabled={busy || dictation.recording}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void analyze(text);
            }
          }}
          placeholder={
            dictation.recording
              ? 'Je vous écoute…'
              : dictation.transcribing
                ? 'Transcription en cours…'
                : 'Ajouter une action, avec son échéance et son rappel…'
          }
          className={`min-h-[2.5rem] min-w-0 flex-1 resize-none border-0 bg-transparent px-2 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0 disabled:opacity-70 ${
            dictation.recording ? 'hidden' : ''
          }`}
        />
        <button
          type="button"
          onClick={() => void dictation.toggle()}
          disabled={busy}
          aria-pressed={dictation.recording}
          aria-label={dictation.recording ? 'Arrêter la dictée' : 'Dicter une action'}
          title={dictation.recording ? 'Arrêter la dictée' : 'Dicter'}
          className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-50 ${
            dictation.recording
              ? 'bg-red-50 text-red-600 ring-1 ring-red-200 hover:bg-red-100'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          {dictation.recording ? <RecordingIcon /> : <MicIcon className="h-5 w-5" />}
        </button>
        <Button type="submit" size="sm" disabled={busy || dictation.recording || !text.trim()} className="h-10">
          {analyzing ? 'Analyse…' : 'Ajouter'}
        </Button>
      </form>

      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-1">
        <p className="text-xs text-slate-500">
          {dictation.recording
            ? 'Parlez naturellement, puis cliquez sur le carré rouge pour terminer : le texte sera analysé.'
            : <>Plusieurs actions d&apos;un coup, c&apos;est possible. Exemple : « {EXAMPLES[exampleIndex]} ».</>}
        </p>
        <button
          type="button"
          onClick={() => setDrafts([emptyDraft(text.trim().slice(0, 200))])}
          disabled={busy || dictation.recording}
          className="text-xs font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline disabled:opacity-50"
        >
          Formulaire détaillé
        </button>
      </div>
      {shownError && <p className="px-1 text-sm text-red-600">{shownError}</p>}
    </section>
  );
}
