'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import TaskFields, { draftFromInput, draftToPayload, emptyDraft, type TaskDraft } from '@/components/TaskFields';
import { useDictation } from '@/components/useDictation';
import { describeFailedResponse } from '@/lib/userErrors';
import { normalizeTaskInputs, TASK_TEXT_MAX } from '@/lib/taskInput';

// Ajout de tâches : l'utilisateur écrit ou dicte une ou plusieurs choses à
// faire, en langage naturel. Le texte est analysé en tâches proposées
// (titre, date, heure, rappel) qu'il relit et corrige avant d'enregistrer.
export default function TaskComposer() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<TaskDraft[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dictation = useDictation((spoken) => {
    const combined = text.trim() ? `${text.trim()} ${spoken}` : spoken;
    setText(combined);
    void analyze(combined);
  });

  async function analyze(source: string) {
    const value = source.trim();
    if (!value) return;
    setError(null);
    setNotice(null);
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
      if (tasks.length > 0) {
        setDrafts(tasks.map(draftFromInput));
        if (tasks.length > 1) setNotice(`${tasks.length} tâches repérées : vérifiez-les avant d'enregistrer.`);
      } else {
        // Rien de reconnu (ou analyse indisponible) : le texte devient le
        // titre, à compléter à la main.
        setDrafts([emptyDraft(value.slice(0, 200))]);
        setNotice(
          body.fallback
            ? "L'analyse automatique est indisponible : complétez l'échéance à la main si besoin."
            : "Aucune échéance repérée : ajoutez-en une si besoin."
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
    setDrafts(null);
    setNotice(null);
    setError(null);
    dictation.clearError();
  }

  async function save() {
    if (!drafts) return;
    const payload = drafts.map(draftToPayload);
    if (payload.some((t) => !t.title)) {
      setError('Chaque tâche doit avoir un titre.');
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

  return (
    <Card className="p-4 sm:p-5">
      {drafts === null ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void analyze(text);
          }}
          className="space-y-2"
        >
          <label htmlFor="task-composer-text" className="text-sm font-medium text-slate-900">
            Ajouter une tâche
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <textarea
              id="task-composer-text"
              value={text}
              rows={2}
              maxLength={TASK_TEXT_MAX}
              disabled={busy || dictation.recording}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void analyze(text);
                }
              }}
              placeholder="Ex. : envoyer le devis à Martin vendredi à 15h, me le rappeler une heure avant"
              className="min-w-0 flex-1 resize-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-60"
            />
            <div className="flex gap-2 sm:flex-col">
              <Button
                type="button"
                variant={dictation.recording ? 'danger' : 'secondary'}
                onClick={() => void dictation.toggle()}
                disabled={busy}
                aria-pressed={dictation.recording}
                className="flex-1"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
                </svg>
                {dictation.recording ? 'Arrêter' : 'Dicter'}
              </Button>
              <Button type="submit" disabled={busy || dictation.recording || !text.trim()} className="flex-1">
                {analyzing ? 'Analyse…' : 'Ajouter'}
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500" aria-live="polite">
              {dictation.recording
                ? 'Je vous écoute… cliquez sur « Arrêter » quand vous avez fini.'
                : dictation.transcribing
                  ? 'Transcription en cours…'
                  : 'Écrivez ou dictez naturellement : date, heure et rappel sont repérés pour vous. Plusieurs tâches à la fois, c’est possible.'}
            </p>
            <button
              type="button"
              onClick={() => setDrafts([emptyDraft(text.trim().slice(0, 200))])}
              disabled={busy || dictation.recording}
              className="text-xs font-medium text-brand-700 hover:text-brand-800 disabled:opacity-50"
            >
              Saisie détaillée
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium text-slate-900">
              {drafts.length > 1 ? 'Nouvelles tâches' : 'Nouvelle tâche'}
            </p>
            {notice && <p className="mt-0.5 text-xs text-slate-500">{notice}</p>}
          </div>
          {drafts.map((draft, i) => (
            <div key={i} className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
              <TaskFields
                idPrefix={`new-task-${i}`}
                value={draft}
                disabled={saving}
                onChange={(next) => setDrafts(drafts.map((d, j) => (j === i ? next : d)))}
              />
              {drafts.length > 1 && (
                <button
                  type="button"
                  onClick={() => setDrafts(drafts.filter((_, j) => j !== i))}
                  disabled={saving}
                  className="text-xs font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
                >
                  Retirer cette tâche
                </button>
              )}
            </div>
          ))}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={reset} disabled={saving}>
              Annuler
            </Button>
            <Button type="button" onClick={() => void save()} disabled={saving}>
              {saving ? 'Enregistrement…' : drafts.length > 1 ? `Enregistrer les ${drafts.length} tâches` : 'Enregistrer'}
            </Button>
          </div>
        </div>
      )}
      {shownError && <p className="mt-3 text-sm text-red-600">{shownError}</p>}
    </Card>
  );
}
