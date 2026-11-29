'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Card';
import { describeFailedResponse } from '@/lib/userErrors';

// Réglages automatiques des documents générés à partir d'un corpus :
// ajout à sa mémoire et envoi par email, désactivés par défaut.
export default function GeneratedDocSettings({
  chatbotId,
  initialAutoMemory,
  initialAutoEmail,
}: {
  chatbotId: string;
  initialAutoMemory: boolean;
  initialAutoEmail: string | null;
}) {
  const router = useRouter();
  const [autoMemory, setAutoMemory] = useState(initialAutoMemory);
  const [email, setEmail] = useState(initialAutoEmail ?? '');
  const [savedEmail, setSavedEmail] = useState(initialAutoEmail ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function patch(payload: Record<string, unknown>): Promise<boolean> {
    setSaving(true);
    setError(null);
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
      setError('Impossible de contacter le serveur.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 border-t border-slate-100 pt-4">
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={autoMemory}
          disabled={saving}
          onChange={async (e) => {
            if (await patch({ generatedAutoMemory: e.target.checked })) setAutoMemory(e.target.checked);
          }}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
        />
        <span>
          <span className="block text-sm font-medium text-slate-900">Ajouter automatiquement à la mémoire de ce corpus</span>
          <span className="block text-xs text-slate-500">
            Chaque document généré à partir de ce corpus devient l&apos;une de ses sources. Sinon, ajoutez-les un par un
            depuis la Bibliothèque.
          </span>
        </span>
      </label>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const value = email.trim();
          if (await patch({ generatedAutoEmail: value || null })) setSavedEmail(value);
        }}
        className="space-y-1.5"
      >
        <Label htmlFor={`auto-email-${chatbotId}`}>Envoyer automatiquement chaque nouveau document à</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id={`auto-email-${chatbotId}`}
            type="email"
            value={email}
            disabled={saving}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Laisser vide pour ne rien envoyer"
          />
          <Button type="submit" variant="secondary" disabled={saving || email.trim() === savedEmail}>
            Enregistrer
          </Button>
        </div>
        <p className="text-xs text-slate-500">Le document part en PDF dès sa création. Vous pouvez aussi l&apos;envoyer à la main.</p>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
