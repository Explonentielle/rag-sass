'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { CATALOG_TEMPLATE_LABEL_MAX } from '@/lib/catalog/catalogTemplates';
import type { CatalogField } from '@/types/database';

// « Enregistrer comme modèle » sous l'éditeur des champs (roadmap V2 P3.21) : les champs affichés, pas forcément enregistrés sur le corpus.
export default function SaveCatalogTemplateButton({ organizationId, getFields }: { organizationId: string; getFields: () => CatalogField[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch('/api/catalog-templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId, label, fields: getFields() }),
    }).catch(() => null);
    setLoading(false);
    if (!res?.ok) {
      const body = await res?.json().catch(() => ({}));
      setError(body?.error || 'Le modèle n’a pas pu être enregistré.');
      return;
    }
    setSaved(label.trim());
    setLabel('');
    setOpen(false);
    router.refresh();
  }

  function openDialog() {
    if (getFields().length === 0) {
      setSaved(null);
      setError('Ajoutez au moins un champ avant de l’enregistrer comme modèle.');
      return;
    }
    setError(null);
    setOpen(true);
  }

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={openDialog}>
        Enregistrer comme modèle
      </Button>
      {!open && error && <span className="text-sm text-danger-600">{error}</span>}
      {!open && saved && (
        <span className="text-sm text-success-600">
          Modèle « {saved} » enregistré : il est proposé dans « Partir d’un modèle » de vos autres catalogues.
        </span>
      )}
      {open && (
        <Dialog
          open
          onClose={() => setOpen(false)}
          dismissible={!loading}
          size="sm"
          title="Enregistrer comme modèle"
          description="Les champs affichés et leurs réglages, sans les valeurs propres à ce fichier : chaque import retrouve les siennes. Le modèle se modifie ensuite dans Paramètres, Modèles."
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="catalog-template-label">Nom du modèle</Label>
              <Input
                id="catalog-template-label"
                type="text"
                required
                maxLength={CATALOG_TEMPLATE_LABEL_MAX}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ex. Boutique de livres"
                data-autofocus
              />
            </div>
            {error && <p className="text-sm text-danger-600">{error}</p>}
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Enregistrement…' : 'Enregistrer le modèle'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
