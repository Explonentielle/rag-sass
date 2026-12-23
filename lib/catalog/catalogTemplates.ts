import { CATALOG_FIELDS_MAX, CATALOG_PRESETS, parseCatalogFields } from '@/lib/catalog/catalogFields';
import type { CatalogField } from '@/types/database';

// Modèles de catalogue de l'organisation (roadmap V2 P3.21), sans accès à la base : la lecture est dans loadCatalogTemplates.ts.

export const CATALOG_TEMPLATE_LABEL_MAX = 80;
/** Modèles par organisation : au-delà, le menu des champs devient illisible. */
export const CATALOG_TEMPLATES_MAX = 50;
export const CATALOG_TEMPLATE_LABEL_ERROR = `Donnez un nom au modèle (${CATALOG_TEMPLATE_LABEL_MAX} caractères au plus).`;
export const CATALOG_TEMPLATE_FIELDS_ERROR = `Champs du modèle invalides : il en faut au moins un, et ${CATALOG_FIELDS_MAX} au plus.`;
export const CATALOG_TEMPLATES_UNAVAILABLE ='Les modèles de catalogue ne sont pas encore disponibles. Réessayez un peu plus tard.';

/** Ce que le menu et la page Modèles montrent d'un modèle de l'organisation. */
export interface CatalogTemplateSummary {
  id: string;
  label: string;
  fields: CatalogField[];
}

/** Nom d'un modèle reçu d'un écran, nettoyé ; null s'il est vide ou trop long. */
export function parseTemplateLabel(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const label = raw.replace(/\s+/g, ' ').trim();
  return label && label.length <= CATALOG_TEMPLATE_LABEL_MAX ? label : null;
}

/** Champs validés comme ceux d'un corpus (null si vides ou invalides), sans valeurs connues : l'import ne les remplit que si elles sont vides (withFileExamples). */
export function parseTemplateFields(raw: unknown): CatalogField[] | null {
  const fields = parseCatalogFields(raw);
  if (!fields || fields.length === 0) return null;
  return fields.map((f) => ({ ...f, examples: [] }));
}

export interface CatalogTemplateChoice {
  value: string;
  label: string;
  fields: CatalogField[];
  group: 'app' | 'organization';
}

const ORG_PREFIX = 'org:';

/** Options du menu « Partir d'un modèle » : ceux de l'application, puis ceux de l'organisation par nom. */
export function catalogTemplateChoices(orgTemplates: CatalogTemplateSummary[] = []): CatalogTemplateChoice[] {
  return [
    ...CATALOG_PRESETS.map((p): CatalogTemplateChoice => ({ value: p.id, label: `${p.label} : ${p.description}`, fields: p.fields, group: 'app' })),
    ...[...orgTemplates]
      .sort((a, b) => a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' }))
      .map((t): CatalogTemplateChoice => ({ value: `${ORG_PREFIX}${t.id}`, label: t.label, fields: t.fields, group: 'organization' })),
  ];
}

/** Ligne de la base lue en modèle utilisable ; null si ses champs ne passent plus la validation. */
export function toTemplateSummary(row: { id: string; label: string; fields: unknown }): CatalogTemplateSummary | null {
  const fields = parseTemplateFields(row.fields);
  return fields ? { id: row.id, label: row.label, fields } : null;
}
