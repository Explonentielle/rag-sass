'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Card';
import { describeFailedResponse } from '@/lib/userErrors';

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
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={enabled}
          disabled={saving}
          onChange={(e) => void toggle(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500 disabled:opacity-50"
        />
        <span>
          <span className="block text-sm font-medium text-slate-900">Relever les actions des réunions enregistrées</span>
          <span className="block text-xs text-slate-500">
            Les engagements explicites (qui fait quoi, pour quand) sont ajoutés à la page Tâches. Les réunions déjà
            enregistrées ne sont pas relues.
          </span>
        </span>
      </label>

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
          Reçoit les rappels des tâches issues de ce corpus. Laissée vide, chaque rappel part à la personne qui a
          enregistré la réunion.
        </p>
      </form>
      {notice && <p className="text-xs text-emerald-700">{notice}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
