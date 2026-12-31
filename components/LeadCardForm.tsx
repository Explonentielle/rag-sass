'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Input, Label, Select, Textarea } from '@/components/ui/Card';
import { CARD_LIMITS, LEAD_STATUSES, LEAD_STATUS_LABELS, type LeadCard, type LeadStatus } from '@/lib/agent/leadCard';

type CrmState = 'ready' | 'unset' | 'plan';

const FIELDS: { key: Exclude<keyof LeadCard, 'note'>; label: string; type: string }[] = [
  { key: 'name', label: 'Nom', type: 'text' },
  { key: 'company', label: 'Entreprise', type: 'text' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'phone', label: 'Téléphone', type: 'tel' },
];

/** Fiche prospect : coordonnées, suivi et note, puis envoi au CRM du corpus. */
export default function LeadCardForm({
  leadId,
  initialCard,
  initialStatus,
  initialSentAt,
  editable,
  crm,
  crmSettingsHref,
}: {
  leadId: string;
  initialCard: LeadCard;
  initialStatus: LeadStatus;
  initialSentAt: string | null;
  /** Faux tant que la migration 0083 n'est pas appliquée. */
  editable: boolean;
  crm: CrmState;
  crmSettingsHref: string;
}) {
  const router = useRouter();
  const [card, setCard] = useState(initialCard);
  const [status, setStatus] = useState(initialStatus);
  const [sentAt, setSentAt] = useState(initialSentAt);
  const [busy, setBusy] = useState<'save' | 'send' | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  async function call(url: string, init: RequestInit): Promise<{ ok: boolean; error?: string; sentAt?: string }> {
    try {
      const res = await fetch(url, init);
      const body = await res.json().catch(() => ({}));
      return { ok: res.ok, error: body.error ?? 'L’enregistrement a échoué. Réessayez.', sentAt: body.sentAt };
    } catch {
      return { ok: false, error: 'Impossible de contacter le serveur.' };
    }
  }

  const save = () =>
    call(`/api/leads/${leadId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ card, status }) });

  async function run(action: 'save' | 'send') {
    setBusy(action);
    setMessage(null);
    // L'envoi part de la fiche enregistrée : on enregistre d'abord ce qui est à l'écran.
    const saved = editable ? await save() : { ok: true };
    const result = saved.ok && action === 'send' ? await call(`/api/leads/${leadId}/crm`, { method: 'POST' }) : saved;
    setBusy(null);
    if (!result.ok) return setMessage({ text: result.error ?? 'L’action a échoué.', error: true });
    if (action === 'send' && 'sentAt' in result && result.sentAt) setSentAt(result.sentAt);
    setMessage({ text: action === 'send' ? 'Fiche envoyée au CRM.' : 'Fiche enregistrée.' });
    router.refresh();
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run('save');
      }}
      className="space-y-6"
    >
      {!editable && <p className="rounded-xl bg-brass-50 px-4 py-3 text-sm text-brass-800">La saisie sera ouverte très bientôt.</p>}
      <fieldset disabled={!editable || busy !== null} className="grid gap-5 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.key} className="space-y-1.5">
            <Label htmlFor={`fiche-${f.key}`}>{f.label}</Label>
            <Input id={`fiche-${f.key}`} type={f.type} value={card[f.key]} maxLength={CARD_LIMITS[f.key]} autoComplete="off" onChange={(e) => setCard({ ...card, [f.key]: e.target.value })} />
          </div>
        ))}
        <div className="space-y-1.5">
          <Label htmlFor="fiche-suivi">Suivi</Label>
          <Select id="fiche-suivi" value={status} onChange={(e) => setStatus(e.target.value as LeadStatus)}>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LEAD_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="fiche-note">Note</Label>
          <Textarea id="fiche-note" rows={5} value={card.note} maxLength={CARD_LIMITS.note} placeholder="Ce qui a été dit au téléphone, devis envoyé, prochaine étape…" onChange={(e) => setCard({ ...card, note: e.target.value })} />
        </div>
      </fieldset>

      {message && (
        <p role="status" className={`text-sm font-medium ${message.error ? 'text-danger-600' : 'text-success-700'}`}>
          {message.text}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!editable || busy !== null}>
          {busy === 'save' ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
        {crm === 'ready' ? (
          <Button type="button" variant="secondary" disabled={busy !== null} onClick={() => run('send')}>
            {busy === 'send' ? 'Envoi…' : sentAt ? 'Renvoyer au CRM' : 'Envoyer au CRM'}
          </Button>
        ) : (
          <ButtonLink href={crm === 'plan' ? '/dashboard/plan' : crmSettingsHref} variant="ghost">
            {crm === 'plan' ? 'Envoi au CRM : dès le palier PME' : 'Brancher un CRM sur ce corpus'}
          </ButtonLink>
        )}
        {sentAt && (
          <span className="text-sm text-slate-600">
            Envoyée au CRM le {new Date(sentAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </div>
    </form>
  );
}
