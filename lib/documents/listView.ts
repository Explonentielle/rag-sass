// Listes de l'onglet Connaissances (produits du catalogue, autres documents) : recherche par nom, taille de page et
// numéro de page lus dans l'adresse, sans JavaScript. 1 000 au plus : c'est le maximum d'une lecture en base.

// 25 par défaut, partout (demande du fondateur du 2026-12-24) : des pages courtes qui s'affichent vite.
export const LIST_PAGE_SIZES = [25, 50, 100, 200, 1000] as const;
export const DEFAULT_LIST_PAGE_SIZE = 25;

export interface ListView {
  query: string;
  page: number;
  size: number;
}

/** Taille de page proposée, sinon celle par défaut. */
export function parsePageSize(raw: unknown): number {
  const size = Number(raw);
  return (LIST_PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_LIST_PAGE_SIZE;
}

/** Valeurs de l'adresse ramenées à des valeurs sûres : recherche de 100 caractères, page ≥ 1, taille proposée. */
export function parseListView(raw: { query?: string; page?: string; size?: string }): ListView {
  return {
    query: (raw.query ?? '').trim().slice(0, 100),
    page: Math.max(1, Math.floor(Number(raw.page)) || 1),
    size: parsePageSize(raw.size),
  };
}

/** Motif `ilike` qui cherche le texte tel quel, sans que % ou _ tapés par l'utilisateur servent de jokers. */
export function containsPattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** Lignes à lire pour cette page : bornes incluses, comme `range` de Supabase. */
export function pageRange(view: Pick<ListView, 'page' | 'size'>): [number, number] {
  return [(view.page - 1) * view.size, view.page * view.size - 1];
}

export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}
