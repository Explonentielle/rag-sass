'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Input, Label } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import CatalogFieldsEditor from '@/components/CatalogFieldsEditor';
import { CATALOG_TEMPLATE_LABEL_MAX, type CatalogTemplateSummary } from '@/lib/catalog/catalogTemplates';
import type { CatalogField } from '@/types/database';

// Modifier un modèle de catalogue depuis la page Modèles (roadmap V2 P3.21) : son nom et ses champs, avec l'éditeur du corpus.
export default function EditCatalogTemplateButton({
  template,
  orgTemplates,
}: {
  template: CatalogTemplateSummary;
  orgTemplates: CatalogTemplateSummary[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState(template.label);

  async function save(fields: CatalogField[]): Promise<string | null> {
    if (!label.trim()) return 'Donnez un nom au modèle.';
    if (fields.length === 0) return 'Un modèle garde au moins un champ : supprimez-le plutôt.';
    const res = await fetch(`/api/catalog-templates/${template.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, fields }),
    }).catch(() => null);
    if (!res?.ok) {
      const body = await res?.json().catch(() => ({}));
      return body?.error || 'Le modèle n’a pas pu être enregistré.';
    }
    setOpen(false);
    router.refresh();
    return null;
  }

  function cancel() {
    setOpen(false);
    setLabel(template.label);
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
    <Dialog
      open
      onClose={cancel}
      size="lg"
      title="Modifier le modèle de catalogue"
      description="Les critères de recherche proposés quand ce modèle est choisi dans « Partir d’un modèle ». Les corpus qui l’ont déjà utilisé gardent leurs champs."
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={`catalog-template-${template.id}`}>Nom du modèle</Label>
          <Input
            id={`catalog-template-${template.id}`}
            type="text"
            required
            maxLength={CATALOG_TEMPLATE_LABEL_MAX}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <CatalogFieldsEditor
          initialFields={template.fields}
          detectedLabel="Champs de ce modèle"
          orgTemplates={orgTemplates.filter((t) => t.id !== template.id)}
          submitLabel="Enregistrer le modèle"
          onSubmit={save}
        />
      </div>
    </Dialog>
  );
}
