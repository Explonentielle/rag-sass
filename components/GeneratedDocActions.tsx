'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { describeFailedResponse } from '@/lib/userErrors';
import GeneratedDocSaveCard, { type SaveDestination } from '@/components/GeneratedDocSaveCard';
import type { GeneratedDocumentExport, ScheduledEmailStatus } from '@/types/database';
import { useConfirm } from '@/components/ui/ConfirmDialog';

interface EmailRow {
  id: string;
  recipients: string[];
  sendAt: string;
  status: ScheduledEmailStatus;
  error: string | null;
}

const STATUS_LABELS: Record<ScheduledEmailStatus, string> = {
  scheduled: 'Planifié',
  sending: 'En cours',
  sent: 'Envoyé',
  failed: 'Échec',
  cancelled: 'Annulé',
};

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Actions sur un document généré : téléchargement, mémoire d'un corpus,
// envoi par email immédiat ou planifié.
export default function GeneratedDocActions({
  id,
  title,
  corpora,
  memoryCorpusId,
  emails,
  defaultRecipient,
  saveDestinations,
  exports,
  canManageConnectors,
}: {
  id: string;
  title: string;
  corpora: { id: string; name: string }[];
  memoryCorpusId: string | null;
  emails: EmailRow[];
  defaultRecipient: string | null;
  saveDestinations: SaveDestination[];
  exports: GeneratedDocumentExport[];
  canManageConnectors: boolean;
}) {
  const confirm = useConfirm();
  const router = useRouter();
  const [memoryTarget, setMemoryTarget] = useState(memoryCorpusId ?? corpora[0]?.id ?? '');
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [memoryMessage, setMemoryMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [recipients, setRecipients] = useState(defaultRecipient ?? '');
  const [subject, setSubject] = useState(title);
  const [message, setMessage] = useState('');
  const [format, setFormat] = useState<'pdf' | 'docx'>('pdf');
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [sendAt, setSendAt] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const memoryName = corpora.find((c) => c.id === memoryCorpusId)?.name;

  async function call(url: string, method: string, body?: unknown): Promise<{ ok: boolean; text?: string }> {
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) return { ok: false, text: describeFailedResponse(res.status, await res.text().catch(() => '')) };
      return { ok: true };
    } catch {
      return { ok: false, text: 'Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.' };
    }
  }

  async function addMemory() {
    if (!memoryTarget) return;
    setMemoryBusy(true);
    setMemoryMessage(null);
    const res = await call(`/api/generated-documents/${id}/memory`, 'POST', { chatbotId: memoryTarget });
    setMemoryBusy(false);
    setMemoryMessage(res.ok ? { ok: true, text: 'Ajouté : le corpus peut maintenant citer ce document.' } : { ok: false, text: res.text ?? '' });
    if (res.ok) router.refresh();
  }

  async function removeMemory() {
    setMemoryBusy(true);
    setMemoryMessage(null);
    const res = await call(`/api/generated-documents/${id}/memory`, 'DELETE');
    setMemoryBusy(false);
    setMemoryMessage(res.ok ? { ok: true, text: 'Retiré de la mémoire du corpus.' } : { ok: false, text: res.text ?? '' });
    if (res.ok) router.refresh();
  }

  async function sendEmail(e: React.FormEvent) {
    e.preventDefault();
    const list = recipients
      .split(/[,;\s]+/)
      .map((r) => r.trim())
      .filter(Boolean);
    if (when === 'later' && !sendAt) {
      setEmailMessage({ ok: false, text: "Choisissez la date et l'heure d'envoi." });
      return;
    }
    const confirmText =
      when === 'now'
        ? `Envoyer « ${title} » maintenant à ${list.join(', ')} ?`
        : `Planifier l'envoi de « ${title} » à ${list.join(', ')} ?`;
    if (!(await confirm({ title: confirmText, confirmLabel: when === 'now' ? 'Envoyer' : 'Planifier' }))) return;

    setEmailBusy(true);
    setEmailMessage(null);
    const res = await call(`/api/generated-documents/${id}/email`, 'POST', {
      recipients: list,
      subject,
      message,
      format,
      sendAt: when === 'later' ? new Date(sendAt).toISOString() : null,
    });
    setEmailBusy(false);
    setEmailMessage(
      res.ok
        ? { ok: true, text: when === 'now' ? 'Email envoyé.' : 'Envoi planifié.' }
        : { ok: false, text: res.text ?? '' }
    );
    if (res.ok) {
      setMessage('');
      router.refresh();
    }
  }

  async function cancelEmail(emailId: string) {
    if (!(await confirm({ title: 'Annuler cet envoi planifié ?', confirmLabel: 'Annuler l’envoi', cancelLabel: 'Garder', tone: 'danger' }))) return;
    const res = await call(`/api/scheduled-emails/${emailId}`, 'DELETE');
    if (res.ok) router.refresh();
    else setEmailMessage({ ok: false, text: res.text ?? '' });
  }

  return (
    <div className="space-y-4">
      <Card className="p-5 pt-3">
        <p className="text-sm font-semibold text-slate-900">Télécharger</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={`/api/generated-documents/${id}/export?format=pdf`}
            className="inline-flex items-center rounded-md border-2 border-slate-900 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-slate-50"
          >
            PDF
          </a>
          <a
            href={`/api/generated-documents/${id}/export?format=docx`}
            className="inline-flex items-center rounded-md border-2 border-slate-900 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-slate-50"
          >
            Word
          </a>
        </div>
      </Card>

      <GeneratedDocSaveCard
        id={id}
        destinations={saveDestinations}
        exports={exports}
        canManageConnectors={canManageConnectors}
      />

      <Card className="p-5">
        <p className="text-sm font-semibold text-slate-900">Mémoire d&apos;un corpus</p>
        <p className="mt-1 text-xs text-slate-500">
          Ajouté à la mémoire, le document fait partie des sources du corpus : ses réponses peuvent le citer.
        </p>
        {memoryCorpusId ? (
          <div className="mt-3 space-y-2 text-sm">
            <p className="text-slate-700">
              Dans la mémoire de <span className="font-medium">{memoryName ?? 'un corpus'}</span>.
            </p>
            <Button type="button" variant="secondary" size="sm" disabled={memoryBusy} onClick={() => void removeMemory()}>
              {memoryBusy ? '…' : 'Retirer de la mémoire'}
            </Button>
          </div>
        ) : corpora.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Créez d&apos;abord un corpus.</p>
        ) : (
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="memory-corpus" className="sr-only">
              Corpus
            </label>
            <select id="memory-corpus" value={memoryTarget} onChange={(e) => setMemoryTarget(e.target.value)} className={fieldClass}>
              {corpora.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <Button type="button" size="sm" disabled={memoryBusy || !memoryTarget} onClick={() => void addMemory()}>
              {memoryBusy ? 'Ajout…' : 'Ajouter'}
            </Button>
          </div>
        )}
        {memoryMessage && (
          <p className={`mt-2 text-sm ${memoryMessage.ok ? 'text-success-700' : 'text-danger-600'}`}>{memoryMessage.text}</p>
        )}
      </Card>

      <Card className="p-5">
        <p className="text-sm font-semibold text-slate-900">Envoyer par email</p>
        <form onSubmit={sendEmail} className="mt-3 space-y-3">
          <div className="space-y-1">
            <label htmlFor="email-to" className="text-xs font-medium text-slate-600">
              Destinataires (5 au maximum, séparés par des virgules)
            </label>
            <input
              id="email-to"
              value={recipients}
              onChange={(e) => setRecipients(e.target.value)}
              placeholder="adresse@exemple.fr"
              className={fieldClass}
              required
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="email-subject" className="text-xs font-medium text-slate-600">
              Objet
            </label>
            <input id="email-subject" value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} className={fieldClass} required />
          </div>
          <div className="space-y-1">
            <label htmlFor="email-message" className="text-xs font-medium text-slate-600">
              Message (facultatif)
            </label>
            <textarea id="email-message" value={message} rows={3} maxLength={4000} onChange={(e) => setMessage(e.target.value)} className={fieldClass} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="email-format" className="text-xs font-medium text-slate-600">
                Pièce jointe
              </label>
              <select id="email-format" value={format} onChange={(e) => setFormat(e.target.value === 'docx' ? 'docx' : 'pdf')} className={fieldClass}>
                <option value="pdf">PDF</option>
                <option value="docx">Word</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="email-when" className="text-xs font-medium text-slate-600">
                Envoi
              </label>
              <select id="email-when" value={when} onChange={(e) => setWhen(e.target.value === 'later' ? 'later' : 'now')} className={fieldClass}>
                <option value="now">Maintenant</option>
                <option value="later">Planifier</option>
              </select>
            </div>
          </div>
          {when === 'later' && (
            <div className="space-y-1">
              <label htmlFor="email-date" className="text-xs font-medium text-slate-600">
                Date et heure
              </label>
              <input id="email-date" type="datetime-local" value={sendAt} onChange={(e) => setSendAt(e.target.value)} className={fieldClass} />
            </div>
          )}
          <Button type="submit" size="sm" disabled={emailBusy}>
            {emailBusy ? 'Envoi…' : when === 'now' ? 'Envoyer' : "Planifier l'envoi"}
          </Button>
          {emailMessage && (
            <p className={`text-sm ${emailMessage.ok ? 'text-success-700' : 'text-danger-600'}`}>{emailMessage.text}</p>
          )}
        </form>

        {emails.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-100 pt-2 text-sm">
            {emails.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate text-slate-700">{e.recipients.join(', ')}</span>
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  {STATUS_LABELS[e.status]} · {formatWhen(e.sendAt)}
                  {e.status === 'scheduled' && (
                    <button type="button" onClick={() => void cancelEmail(e.id)} className="font-medium text-danger-700 hover:text-danger-800">
                      Annuler
                    </button>
                  )}
                </span>
                {e.status === 'failed' && e.error && <span className="w-full text-xs text-danger-600">{e.error}</span>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
