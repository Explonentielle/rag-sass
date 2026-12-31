'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Card';
import { answerContent, answerFilename } from '@/lib/dashboard/corpusOverview';
import { DOCUMENT_POLL_TIMEOUT_MS, pollDocumentUntilDone, uploadDocumentFile } from '@/lib/documents/clientDocumentUpload';

const MAX_ANSWER = 5000;

/** Question restée sans réponse : la réponse écrite ici devient un document du corpus. */
export default function AnswerQuestionForm({ chatbotId, question, detail, isPublic }: { chatbotId: string; question: string; detail: string; isPublic: boolean }) {
  const router = useRouter();
  const fieldId = useId();
  const [state, setState] = useState<'closed' | 'open' | 'sending' | 'added'>('closed');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!answer.trim()) return;
    setState('sending');
    setError(null);
    const file = new File([answerContent(question, answer)], answerFilename(question), { type: 'text/markdown' });
    const result = await uploadDocumentFile(chatbotId, file).catch(() => null);
    if (!result?.ok) {
      setState('open');
      setError(result?.error ?? 'La réponse n’a pas pu être envoyée. Réessayez.');
      return;
    }
    setState('added');
    pollDocumentUntilDone(result.documentId, Date.now() + DOCUMENT_POLL_TIMEOUT_MS, () => router.refresh());
  }

  return (
    <li className="border-t border-slate-300 py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="line-clamp-3 break-words font-medium text-slate-900">« {question} »</p>
          <p className="text-sm text-slate-600">{detail}</p>
        </div>
        {state === 'closed' && (
          <Button variant="secondary" size="sm" className="flex-shrink-0" onClick={() => setState('open')}>
            Ajouter la réponse
          </Button>
        )}
      </div>
      {state === 'added' && (
        <p role="status" className="mt-2 text-sm font-semibold text-success-700">Réponse ajoutée. Le corpus la lit, puis il s’en servira.</p>
      )}
      {(state === 'open' || state === 'sending') && (
        <form onSubmit={handleSubmit} className="mt-3 space-y-2">
          <label htmlFor={fieldId} className="text-sm font-medium text-slate-900">Votre réponse</label>
          <Textarea
            id={fieldId}
            autoFocus
            rows={4}
            maxLength={MAX_ANSWER}
            value={answer}
            disabled={state === 'sending'}
            onChange={(e) => setAnswer(e.target.value)}
          />
          <p className="text-xs text-slate-600">
            Elle devient un document du corpus{isPublic ? ', que vos visiteurs pourront voir cité' : ''}. Vous pourrez la supprimer dans Connaissances.
          </p>
          {error && <p role="alert" className="text-sm text-danger-600">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={state === 'sending' || !answer.trim()}>
              {state === 'sending' ? 'Envoi…' : 'Ajouter au corpus'}
            </Button>
            <Button variant="ghost" size="sm" type="button" disabled={state === 'sending'} onClick={() => setState('closed')}>
              Annuler
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
