'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { Button } from '@/components/ui/Button';

export default function EmailToolToggle({
  chatbotId,
  initialValue,
  initialEmail,
}: {
  chatbotId: string;
  initialValue: boolean;
  initialEmail: string | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialValue);
  const [email, setEmail] = useState(initialEmail ?? '');
  const [savedEmail, setSavedEmail] = useState(initialEmail ?? '');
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
    if (await patch({ allowEmailTool: checked })) setValue(checked);
  }

  async function handleSaveEmail() {
    if (await patch({ notificationEmail: email })) setSavedEmail(email.trim());
  }

  const emailDirty = email.trim() !== savedEmail;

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
            Recevoir les demandes de rappel par email
            <InfoTip label="Recevoir les demandes de rappel par email">
              Exemple : quelqu’un écrit « Pouvez-vous me rappeler demain matin ? ». L’assistant lui demande son accord et
              ses coordonnées, puis vous recevez un email avec sa demande. Sur un site, la demande s’ajoute aussi à la
              liste des prospects.
            </InfoTip>
          </span>
          <span className="block text-xs text-slate-500">
            Quand quelqu’un demande à être recontacté ou à recevoir une information, vous êtes prévenu par email.
          </span>
        </span>
      </div>

      <div className="pl-7">
        <label htmlFor={`notification-email-${chatbotId}`} className="text-xs font-medium text-slate-700">
          Adresse qui reçoit ces emails
        </label>
        <div className="mt-1 flex gap-2">
          <Input
            id={`notification-email-${chatbotId}`}
            type="email"
            value={email}
            disabled={saving}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="vous@exemple.com"
          />
          <Button type="button" onClick={handleSaveEmail} disabled={saving || !emailDirty}>
            Enregistrer
          </Button>
        </div>
        {value && !savedEmail && (
          <p className="mt-1 text-xs text-brass-700">
            Sans adresse enregistrée, vous ne recevrez aucun email.
          </p>
        )}
        {error && <p className="mt-1 text-xs text-danger-600">{error}</p>}
      </div>
    </div>
  );
}
