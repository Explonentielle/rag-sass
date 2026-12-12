'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Card';
import Toggle from '@/components/Toggle';
import { describeFailedResponse } from '@/lib/userErrors';

// Documents générés pour un corpus : la fonction elle-même (marche/arrêt),
// puis deux automatismes facultatifs, ajout à la mémoire et envoi par email.
export default function GeneratedDocSettings({
  chatbotId,
  initialEnabled,
  initialAutoMemory,
  initialAutoEmail,
}: {
  chatbotId: string;
  initialEnabled: boolean;
  initialAutoMemory: boolean;
  initialAutoEmail: string | null;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [autoMemory, setAutoMemory] = useState(initialAutoMemory);
  const [autoEmailOn, setAutoEmailOn] = useState(!!initialAutoEmail);
  const [email, setEmail] = useState(initialAutoEmail ?? '');
  const [savedEmail, setSavedEmail] = useState(initialAutoEmail ?? '');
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
      setError('Impossible de contacter le serveur.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function toggleAutoEmail(next: boolean) {
    if (next) {
      // L'envoi ne s'active vraiment qu'une fois l'adresse enregistrée.
      setAutoEmailOn(true);
      return;
    }
    if (!savedEmail || (await patch({ generatedAutoEmail: null }))) {
      setAutoEmailOn(false);
      setEmail('');
      setSavedEmail('');
    }
  }

  async function saveEmail(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!value) return;
    if (await patch({ generatedAutoEmail: value })) {
      setSavedEmail(value);
      setNotice('Envoi automatique activé.');
    }
  }

  return (
    <div className="space-y-4 border-t border-slate-100 pt-4">
      <Toggle
        id={`docgen-enabled-${chatbotId}`}
        label="Création de documents"
        description="Depuis le chat de ce corpus, et en le choisissant comme source dans Bibliothèque > Documents générés."
        checked={enabled}
        disabled={saving}
        onChange={async (next) => {
          if (await patch({ allowDocumentGeneration: next })) setEnabled(next);
        }}
      />

      {enabled && (
        <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Automatismes, facultatifs</p>
          <Toggle
            id={`docgen-memory-${chatbotId}`}
            label="Ajouter à la mémoire du corpus"
            description="Chaque nouveau document devient une source du corpus. Sinon, ajoutez-les un par un depuis la Bibliothèque."
            checked={autoMemory}
            disabled={saving}
            onChange={async (next) => {
              if (await patch({ generatedAutoMemory: next })) setAutoMemory(next);
            }}
          />
          <div className="space-y-2">
            <Toggle
              id={`docgen-email-${chatbotId}`}
              label="Envoyer par email à la création"
              description="Le document part en PDF dès qu’il est créé."
              checked={autoEmailOn}
              disabled={saving}
              onChange={(next) => void toggleAutoEmail(next)}
            />
            {autoEmailOn && (
              <form onSubmit={saveEmail} className="flex flex-col gap-2 sm:flex-row">
                <label htmlFor={`docgen-email-to-${chatbotId}`} className="sr-only">
                  Adresse de destination
                </label>
                <Input
                  id={`docgen-email-to-${chatbotId}`}
                  type="email"
                  required
                  value={email}
                  disabled={saving}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="adresse@exemple.fr"
                />
                <Button type="submit" variant="secondary" disabled={saving || !email.trim() || email.trim() === savedEmail}>
                  Enregistrer
                </Button>
              </form>
            )}
            {autoEmailOn && !savedEmail && (
              <p className="text-xs text-brass-700">Renseignez l’adresse pour activer l’envoi.</p>
            )}
          </div>
        </div>
      )}
      {notice && <p className="text-xs text-success-700">{notice}</p>}
      {error && <p className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}
