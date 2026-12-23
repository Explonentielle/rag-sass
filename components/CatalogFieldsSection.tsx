'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import CatalogFieldsEditor from '@/components/CatalogFieldsEditor';
import type { CatalogField } from '@/types/database';
import type { CatalogTemplateSummary } from '@/lib/catalog/catalogTemplates';

// Réglage des champs du catalogue depuis l'onglet Connaissances (roadmap V2
// P3.1 bis) : à l'enregistrement, les critères de tous les documents du
// corpus sont recalculés.
export default function CatalogFieldsSection({
  chatbotId,
  initialFields,
  orgTemplates,
  templateOrganizationId,
}: {
  chatbotId: string;
  initialFields: CatalogField[] | null;
  /** Modèles de catalogue de l'organisation et droit d'en enregistrer (roadmap V2 P3.21). */
  orgTemplates?: CatalogTemplateSummary[];
  templateOrganizationId?: string;
}) {
  const router = useRouter();
  const [result, setResult] = useState<string | null>(null);

  async function save(fields: CatalogField[]): Promise<string | null> {
    setResult(null);
    const res = await fetch(`/api/chatbots/${chatbotId}/catalog-fields`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    }).catch(() => null);
    const body = await res?.json().catch(() => ({}));
    if (!res?.ok) return body?.error || 'Les champs n’ont pas pu être enregistrés.';
    setResult(
      body.queued
        ? `Enregistré : les critères de ${Number(body.documents).toLocaleString('fr-FR')} documents se recalculent en arrière-plan, suivi dans la liste des imports ci-dessous.`
        : body.documents > 0
        ? `Enregistré : critères recalculés sur ${body.documents} document${body.documents > 1 ? 's' : ''}, dont ${body.withCriteria} avec des critères.`
        : 'Enregistré.'
    );
    router.refresh();
    return null;
  }

  return (
    <div className="space-y-2">
      {initialFields === null && (
        <p className="text-sm text-slate-500">
          Pas encore de champs : ils seront proposés au premier import de catalogue, ou partez d’un modèle ci-dessous.
        </p>
      )}
      <CatalogFieldsEditor
        initialFields={initialFields ?? []}
        submitLabel="Enregistrer les champs"
        onSubmit={save}
        orgTemplates={orgTemplates}
        templateOrganizationId={templateOrganizationId}
      />
      {result && <p className="text-sm text-success-600">{result}</p>}
    </div>
  );
}
