'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input, Label, Textarea } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';

export default function CreateTemplateForm({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const [label, setLabel] = useState('');
  const [template, setTemplate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch('/api/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId, label, template }),
    });

    setLoading(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Erreur lors de la création.');
      return;
    }

    setLabel('');
    setTemplate('');
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return <Button onClick={() => setOpen(true)}>Créer un modèle</Button>;
  }

  return (
    <Dialog open onClose={() => setOpen(false)} dismissible={!loading} size="md" title="Nouveau modèle de comportement" description="Les consignes que suit l’assistant : son ton, son rôle, ce qu’il doit faire ou éviter.">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label>Nom du modèle</Label>
          <Input
            type="text"
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Ex. Support technique niveau 1"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="new-template-text">Consignes</Label>
          <Textarea
            id="new-template-text"
            required
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            rows={8}
          />
        </div>

        {error && <p className="text-sm text-danger-600">{error}</p>}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
            Annuler
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? 'Création…' : 'Créer le modèle'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
