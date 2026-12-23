'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Card';
import { describeFailedResponse } from '@/lib/userErrors';
import Toggle from '@/components/Toggle';

// Réglages des tâches d'un corpus : création à partir des réunions
// enregistrées, et adresse qui reçoit les rappels de ces tâches.
export default function TaskCaptureSettings({
  chatbotId,
  initialEnabled,
  initialEmail,
  accountEmail,
}: {
  chatbotId: string;
  initialEnabled: boolean;
  initialEmail: string | null;
  accountEmail: string | null;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [email, setEmail] = useState(initialEmail ?? '');
  const [savedEmail, setSavedEmail] = useState(initialEmail ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function patch(payload: Record<string, unknown>): Promise<boolean> {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function toggle(next: boolean) {
    if (await patch({ allowTaskCreation: next })) setEnabled(next);
  }

  async function saveEmail(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (await patch({ taskReminderEmail: value || null })) {
      setSavedEmail(value);
      setNotice('Adresse enregistrée.');
    }
  }

  return (
    <div className="space-y-4 border-t border-slate-100 pt-4">
      <Toggle
        id={`task-capture-${chatbotId}`}
        label="Relever les actions des enregistrements vocaux"
        description="Après une réunion enregistrée, les « je m’en occupe pour vendredi » deviennent des actions avec un rappel, dans la page Actions. Les enregistrements déjà faits ne sont pas relus."
        checked={enabled}
        disabled={saving}
        onChange={(next) => void toggle(next)}
      />

      <form onSubmit={saveEmail} className="space-y-1.5">
        <Label htmlFor={`task-email-${chatbotId}`}>Adresse des rappels</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id={`task-email-${chatbotId}`}
            type="email"
            value={email}
            disabled={saving}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={accountEmail ?? 'adresse@exemple.fr'}
          />
          <Button type="submit" variant="secondary" disabled={saving || email.trim() === savedEmail}>
            Enregistrer
          </Button>
        </div>
        <p className="text-xs text-slate-500">
          Reçoit les rappels des actions issues de ce corpus. Laissée vide, chaque rappel part à la personne qui a
          fait l’enregistrement.
        </p>
      </form>
      {notice && <p className="text-xs text-success-700">{notice}</p>}
      {error && <p className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}
