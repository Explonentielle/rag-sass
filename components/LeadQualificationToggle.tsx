'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { Button } from '@/components/ui/Button';

export default function LeadQualificationToggle({
  chatbotId,
  initialValue,
  initialCriteria,
  initialMeetingLink,
  notificationEmailSet,
}: {
  chatbotId: string;
  initialValue: boolean;
  initialCriteria: string | null;
  initialMeetingLink: string | null;
  /** Lead qualification routes through the same `notification_email` field
   * as the email tool (components/EmailToolToggle.tsx) — only used to word
   * the helper text accurately. */
  notificationEmailSet: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [criteria, setCriteria] = useState(initialCriteria ?? '');
  const [savedCriteria, setSavedCriteria] = useState(initialCriteria ?? '');
  const [meetingLink, setMeetingLink] = useState(initialMeetingLink ?? '');
  const [savedMeetingLink, setSavedMeetingLink] = useState(initialMeetingLink ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function patch(payload: Record<string, unknown>): Promise<boolean> {
    setSaving(true);
    setError(null);

    const res = await fetch(`/api/chatbots/${chatbotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Erreur lors de la mise à jour.');
      return false;
    }
    router.refresh();
    return true;
  }

  async function handleToggle(checked: boolean) {
    if (await patch({ allowLeadQualification: checked })) setValue(checked);
  }

  async function handleSaveCriteria() {
    if (await patch({ leadQualificationCriteria: criteria })) setSavedCriteria(criteria.trim());
  }

  async function handleSaveMeetingLink() {
    if (await patch({ meetingLink })) setSavedMeetingLink(meetingLink.trim());
  }

  const criteriaDirty = criteria.trim() !== savedCriteria;
  const meetingLinkDirty = meetingLink.trim() !== savedMeetingLink;

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={value}
          disabled={saving}
          onChange={(e) => handleToggle(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500 disabled:opacity-50"
        />
        <span className="flex-1">
          <span className="flex items-center text-sm font-medium text-slate-900">
            Repérer les visiteurs intéressés
            <InfoTip label="Repérer les visiteurs intéressés">
              Quand un visiteur parle d’un projet, l’assistant lui pose 2 ou 3 questions (son besoin, son budget, son délai)
              puis le classe : chaud (prêt à avancer), tiède ou froid. Vous recevez un email dès qu’il laisse un email ou un
              téléphone. Sans coordonnées, il est seulement ajouté à la liste des prospects.
            </InfoTip>
          </span>
          <span className="block text-xs text-slate-500">
            L’assistant pose quelques questions aux visiteurs qui ont un projet et vous prévient dès que l’un d’eux laisse ses coordonnées.
          </span>
        </span>
      </div>

      <div className="space-y-3 pl-7">
        <div>
          <span className="flex items-center">
            <label htmlFor={`lead-criteria-${chatbotId}`} className="text-xs font-medium text-slate-700">
              Ce qui fait un bon prospect pour vous (facultatif)
            </label>
            <InfoTip label="Ce qui fait un bon prospect pour vous">
              Écrivez-le comme à un nouveau commercial. Exemple : « Projet de rénovation de plus de 5 000 €, en Île-de-France,
              à démarrer sous 3 mois ». Laissé vide, l’assistant regarde le besoin, le budget et le délai.
            </InfoTip>
          </span>
          <textarea
            id={`lead-criteria-${chatbotId}`}
            value={criteria}
            disabled={saving}
            onChange={(e) => setCriteria(e.target.value)}
            rows={2}
            placeholder="Ex. budget mini 5000€, zone Île-de-France uniquement, disponibilité sous 1 mois..."
            className="mt-1 w-full rounded-lg border border-slate-400 px-3 py-2 text-xs text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
          />
          <div className="mt-1 flex items-center justify-between">
            <p className="text-xs text-slate-500">Laissé vide : besoin, budget et délai.</p>
            <Button type="button" onClick={handleSaveCriteria} disabled={saving || !criteriaDirty}>
              Enregistrer
            </Button>
          </div>
        </div>

        <div>
          <span className="flex items-center">
            <label htmlFor={`meeting-link-${chatbotId}`} className="text-xs font-medium text-slate-700">
              Lien pour prendre rendez-vous (facultatif)
            </label>
            <InfoTip label="Lien pour prendre rendez-vous">
              L’assistant le propose au visiteur dont le projet est concret et qui semble prêt à avancer. Votre page Calendly,
              Cal.com ou votre page Contact : toute adresse web convient.
            </InfoTip>
          </span>
          <div className="mt-1 flex gap-2">
            <Input
              id={`meeting-link-${chatbotId}`}
              type="url"
              value={meetingLink}
              disabled={saving}
              onChange={(e) => setMeetingLink(e.target.value)}
              placeholder="https://calendly.com/..."
            />
            <Button type="button" onClick={handleSaveMeetingLink} disabled={saving || !meetingLinkDirty}>
              Enregistrer
            </Button>
          </div>
        </div>

        {value && !notificationEmailSet && (
          <p className="text-xs text-brass-700">
            Aucune adresse enregistrée dans « Notifications par email » : les prospects sont gardés dans la liste ci-dessus, mais vous ne recevez pas d’email.
          </p>
        )}
        {error && <p className="text-xs text-danger-600">{error}</p>}
      </div>
    </div>
  );
}
