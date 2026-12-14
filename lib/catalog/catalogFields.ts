import type { SupabaseClient } from '@supabase/supabase-js';
import type { CatalogField, CatalogFieldType, Database } from '@/types/database';
import { normalizeTerm } from '@/lib/rag/geo';

// Champs filtrables d'un catalogue, réglés par corpus (roadmap V2 P3.1 bis) :
// l'outil est générique, un secteur n'est qu'un preset de champs. L'ordre des
// champs est leur ordre d'importance : quand rien ne remplit une demande, le
// critère du dernier champ est relâché en premier.

export type { CatalogField, CatalogFieldType };

export const CATALOG_FIELDS_MAX = 20;
const LABEL_MAX = 60;
const UNIT_MAX = 20;
const COLUMNS_MAX = 10;
export const EXAMPLES_MAX = 12;
const EXAMPLE_MAX_CHARS = 60;
export const HINTS_MAX_CHARS = 400;

export const FIELD_TYPES: CatalogFieldType[] = ['liste', 'texte', 'lieu', 'prix', 'nombre', 'duree', 'date'];

export const FIELD_TYPE_LABELS: Record<CatalogFieldType, string> = {
  liste: 'Liste de valeurs',
  texte: 'Texte court',
  lieu: 'Lieu',
  prix: 'Prix',
  nombre: 'Nombre',
  duree: 'Durée',
  date: 'Dates',
};

export function isNumericField(field: Pick<CatalogField, 'type'>): boolean {
  return field.type === 'prix' || field.type === 'nombre' || field.type === 'duree';
}

/** Clé stable d'un champ, tirée de son nom : « Résistance thermique » → resistance_thermique. */
export function fieldKey(label: string): string {
  return normalizeTerm(label).replace(/ /g, '_').slice(0, 40) || 'champ';
}

function field(
  label: string,
  type: CatalogFieldType,
  columns: string[] = [],
  unit: string | null = null,
  reading: Pick<CatalogField, 'secondary' | 'hints'> = {}
): CatalogField {
  return { key: fieldKey(label), label, type, unit, columns, examples: [], ...reading };
}

export interface CatalogPreset {
  id: 'catalogue' | 'voyage' | 'materiaux';
  label: string;
  description: string;
  fields: CatalogField[];
}

// Lecture des demandes sur un champ de disponibilité (roadmap V2 P3.10), réglage des modèles et non règle du moteur.
const STOCK_HINTS =
  '« commander », « acheter », « devis » disent une intention d’achat, pas une disponibilité « sur commande » ; « en stock », « disponible » visent la disponibilité.';

export const CATALOG_PRESETS: CatalogPreset[] = [
  {
    id: 'catalogue',
    label: 'Catalogue',
    description: 'Tout commerce : catégorie, marque, prix, disponibilité.',
    fields: [
      field('Catégorie', 'liste', ['catégorie', 'categorie', 'type', 'famille', 'rayon', 'category'], null, {
        secondary: ['accessoire', 'option', 'service'],
      }),
      field('Marque', 'liste', ['marque', 'fabricant', 'brand']),
      field('Prix', 'prix', ['prix', 'tarif', 'price', 'prix ttc', 'prix ht', 'price from', 'prix à partir de', 'sale price']),
      field('Disponibilité', 'liste', ['disponibilité', 'stock', 'availability', 'en stock', 'in stock', 'stock status'], null, { hints: STOCK_HINTS }),
    ],
  },
  {
    id: 'voyage',
    label: 'Voyage',
    description: 'Séjours, circuits, croisières : destination, départ, durée, formule, prix.',
    fields: [
      field('Destination', 'lieu', ['destination', 'pays', 'ville', 'région', 'lieu', 'country', 'city', 'location']),
      field('Type', 'liste', ['type', 'catégorie', 'type de séjour', 'category', 'product type'], null, {
        secondary: ['option', 'assurance', 'excursion', 'transfert', 'supplément', 'service'],
      }),
      field('Départ', 'lieu', ['départ', 'ville de départ', 'aéroport de départ', 'departure', 'departure city', 'from']),
      field('Dates de départ', 'date', ['dates de départ', 'date de départ', 'dates', 'départs', 'departure dates', 'departure date', 'calendrier']),
      field('Formule', 'liste', ['formule', 'pension', 'formule repas', 'board', 'meal plan'], null, {
        hints:
          '« être libre », « à mon rythme », « indépendant » : exclure les formules à repas imposés (pension complète, demi-pension, tout compris), sans restreindre le type ; « ne rien gérer » : tout compris ou pension complète.',
      }),
      field('Prix', 'prix', ['prix', 'tarif', 'prix par personne', 'price', 'price from', 'prix à partir de']),
      field('Durée', 'duree', ['durée', 'duration', 'nombre de jours', 'nombre de nuits']),
      field('Disponibilité', 'liste', ['disponibilité', 'availability']),
    ],
  },
  {
    id: 'materiaux',
    label: 'Matériaux',
    description: 'Négoce et fiches techniques : catégorie, marque, dimensions, performances, certification.',
    fields: [
      field('Catégorie', 'liste', ['catégorie', 'famille', 'type', 'gamme', 'category']),
      field('Marque', 'liste', ['marque', 'fabricant', 'brand', 'manufacturer']),
      field('Épaisseur', 'nombre', ['épaisseur', 'ep', 'thickness'], 'mm'),
      field('Résistance thermique', 'nombre', ['résistance thermique', 'r'], 'm².K/W'),
      field('Conductivité thermique', 'nombre', ['conductivité thermique', 'lambda'], 'W/m.K'),
      field('Certification', 'liste', ['certification', 'label', 'norme', 'certifications']),
      field('Prix', 'prix', ['prix', 'tarif', 'prix ht', 'prix ttc', 'price']),
      field('Disponibilité', 'liste', ['disponibilité', 'stock', 'availability'], null, { hints: STOCK_HINTS }),
    ],
  },
];

/** Le champ que désigne un nom de colonne ou une clé d'en-tête (« Prix », « - Formule »). */
export function fieldForColumn(fields: CatalogField[], column: string): CatalogField | undefined {
  const name = normalizeTerm(column);
  if (!name) return undefined;
  return fields.find((f) => normalizeTerm(f.label) === name || f.columns.some((c) => normalizeTerm(c) === name));
}

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** Champs reçus d'un écran ou d'un outil, validés ; null si la liste est inutilisable. */
export function parseCatalogFields(raw: unknown): CatalogField[] | null {
  if (!Array.isArray(raw) || raw.length > CATALOG_FIELDS_MAX) return null;
  const fields: CatalogField[] = [];
  const keys = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const r = item as Record<string, unknown>;
    const label = cleanText(r.label, LABEL_MAX);
    const type = r.type as CatalogFieldType;
    if (!label || !FIELD_TYPES.includes(type)) return null;
    let key = fieldKey(label);
    for (let n = 2; keys.has(key); n++) key = `${fieldKey(label)}_${n}`;
    keys.add(key);
    const list = (value: unknown, max: number, chars: number) =>
      Array.isArray(value) ? Array.from(new Set(value.map((v) => cleanText(v, chars)).filter(Boolean))).slice(0, max) : [];
    const secondary = type === 'liste' ? list(r.secondary, EXAMPLES_MAX, EXAMPLE_MAX_CHARS) : [];
    const hints = cleanText(r.hints, HINTS_MAX_CHARS);
    fields.push({
      key,
      label,
      type,
      unit: cleanText(r.unit, UNIT_MAX) || null,
      columns: list(r.columns, COLUMNS_MAX, LABEL_MAX),
      examples: type === 'liste' ? list(r.examples, EXAMPLES_MAX, EXAMPLE_MAX_CHARS) : [],
      ...(secondary.length > 0 && { secondary }),
      ...(hints && { hints }),
    });
  }
  return fields;
}

type Client = SupabaseClient<Database>;

/**
 * Champs d'un corpus ; null s'ils n'ont jamais été réglés. Une lecture en
 * échec (colonne absente avant la migration 0052) ne bloque jamais une
 * recherche ni une indexation : le corpus est alors traité sans champs.
 */
export async function loadCatalogFields(client: Client, chatbotId: string): Promise<CatalogField[] | null> {
  try {
    const { data, error } = await client.from('chatbots').select('catalog_fields').eq('id', chatbotId).maybeSingle();
    if (error || !data) return null;
    return parseCatalogFields(data.catalog_fields);
  } catch {
    return null;
  }
}

export async function saveCatalogFields(client: Client, chatbotId: string, fields: CatalogField[]): Promise<boolean> {
  try {
    const { error } = await client.from('chatbots').update({ catalog_fields: fields }).eq('id', chatbotId);
    return !error;
  } catch {
    return false;
  }
}
