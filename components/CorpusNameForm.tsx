'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card, Input, Label } from '@/components/ui/Card';
import { describeFailedResponse } from '@/lib/userErrors';

export default function CorpusNameForm({ chatbotId, initialName }: { chatbotId: string; initialName: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [saved, setSaved] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = name.trim();
  const dirty = trimmed !== saved;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed || !dirty) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      setSaved(trimmed);
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-5">
      <form onSubmit={handleSubmit} className="space-y-1.5">
        <Label htmlFor="corpus-rename">Nom du corpus</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="corpus-rename"
            value={name}
            maxLength={120}
            disabled={saving}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" disabled={saving || !trimmed || !dirty}>
            {saving ? 'Enregistrement…' : 'Renommer'}
          </Button>
        </div>
        <p className="text-xs text-slate-500">Visible par votre équipe uniquement, jamais par vos visiteurs.</p>
        {error && <p className="text-sm text-danger-600">{error}</p>}
      </form>
    </Card>
  );
}
