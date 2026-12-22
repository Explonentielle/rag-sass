import type { CatalogField } from '@/lib/catalog/catalogFields';
import { normalizeTerm } from '@/lib/rag/geo';

// Produits disponibles d'abord (roadmap V2 P3.25) : parmi les fiches qui
// remplissent les critères, celles en stock passent devant les épuisées, dans
// l'ordre de la recherche (pertinence ou tri demandé) à l'intérieur de chaque
// groupe. Une fiche sans disponibilité lisible reste au milieu.

const AVAILABILITY_FIELD = /^(?:disponibilite|disponibilites|stock|etat du stock|availability|stock status)$/;
const UNAVAILABLE = /\b(?:epuise|epuisee|rupture|indisponible|hors stock|plus disponible|complet|out of stock|sold out)\b/;
const AVAILABLE = /\b(?:en stock|disponible|dernieres places|places disponibles|in stock|available)\b/;

/** Champ de disponibilité d'un corpus, s'il en a un. */
export function availabilityField(fields: CatalogField[]): CatalogField | null {
  return fields.find((f) => AVAILABILITY_FIELD.test(normalizeTerm(f.label)) || AVAILABILITY_FIELD.test(normalizeTerm(f.key.replace(/_/g, ' ')))) ?? null;
}

/** 0 disponible, 1 inconnu (sur commande, absent), 2 indisponible. */
export function stockRank(value: string | null): 0 | 1 | 2 {
  if (!value) return 1;
  const v = normalizeTerm(value);
  if (UNAVAILABLE.test(v)) return 2;
  return AVAILABLE.test(v) ? 0 : 1;
}

/** Trie stable : disponibles, puis inconnus, puis indisponibles. */
export function availableFirst<T>(items: T[], valueOf: (item: T) => string | null): T[] {
  return items
    .map((item, index) => ({ item, index, rank: stockRank(valueOf(item)) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((x) => x.item);
}
