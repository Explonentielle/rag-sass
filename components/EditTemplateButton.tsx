'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input, Label, Textarea } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';

export default function EditTemplateButton({
  templateId,
  initialLabel,
  initialTemplate,
}: {
  templateId: string;
  initialLabel: string;
  initialTemplate: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState(initialLabel);
  const [template, setTemplate] = useState(initialTemplate);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch(`/api/templates/${templateId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, template }),
    });

    setLoading(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Erreur lors de la sauvegarde.');
      return;
    }

    setOpen(false);
    router.refresh();
  }

  function cancel() {
    setOpen(false);
    setLabel(initialLabel);
    setTemplate(initialTemplate);
    setError(null);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-9 rounded-lg px-3 text-sm font-medium text-brand-700 transition-colors hover:bg-brand-50"
      >
        Modifier
      </button>
    );
  }

  return (
    <Dialog open onClose={cancel} dismissible={!loading} size="md" title="Modifier le modèle" description="Les consignes que suit l’assistant : son ton, son rôle, ce qu’il doit faire ou éviter.">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="edit-template-label">Nom du modèle</Label>
          <Input id="edit-template-label" type="text" required value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="edit-template-text">Consignes</Label>
          <Textarea
            id="edit-template-text"
            required
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            rows={8}
          />
        </div>

        {error && <p className="text-sm text-danger-600">{error}</p>}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={cancel}
          >
            Annuler
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
