import type { DocumentStatus } from '@/types/database';
import { DEFAULT_LIST_PAGE_SIZE, parsePageSize } from '@/lib/documents/listView';

// Recherche, filtres et pages de la Bibliothèque (roadmap V2 P6.6), lus dans
// l'adresse : la page reste un composant serveur, sans JavaScript.

export const LIBRARY_QUERY_MAX = 100;

export const LIBRARY_STATES = {
  prets: { label: 'Prêts', statuses: ['indexed'] },
  'en-cours': { label: 'En cours de lecture', statuses: ['pending', 'processing'] },
  illisibles: { label: 'Illisibles', statuses: ['error'] },
} as const satisfies Record<string, { label: string; statuses: DocumentStatus[] }>;

export type LibraryState = keyof typeof LIBRARY_STATES;

export interface LibraryFilters {
  query: string;
  corpusId: string | null;
  state: LibraryState | null;
  page: number;
  /** Lignes par page (paramètre « par »), 25 par défaut. */
  size?: number;
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

function isLibraryState(value: string): value is LibraryState {
  return Object.prototype.hasOwnProperty.call(LIBRARY_STATES, value);
}

/** Filtres valides seulement : un corpus d'une autre organisation ou un état inconnu sont ignorés. */
export function parseLibraryFilters(
  params: Record<string, string | string[] | undefined>,
  corpusIds: readonly string[]
): LibraryFilters {
  const corpus = first(params.corpus);
  const state = first(params.etat);
  const page = Math.floor(Number(first(params.page)));
  return {
    query: first(params.q).trim().slice(0, LIBRARY_QUERY_MAX),
    corpusId: corpusIds.includes(corpus) ? corpus : null,
    state: isLibraryState(state) ? state : null,
    page: Number.isFinite(page) && page > 1 ? page : 1,
    size: parsePageSize(first(params.par)),
  };
}

/** Motif ILIKE « contient », les caractères spéciaux de LIKE pris au pied de la lettre. */
export function containsPattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** Adresse de la Bibliothèque avec ces filtres (la page 1 et les filtres vides sont omis). */
export function libraryHref(basePath: string, filters: LibraryFilters, page = filters.page, size = filters.size ?? DEFAULT_LIST_PAGE_SIZE): string {
  const params = new URLSearchParams();
  if (filters.query) params.set('q', filters.query);
  if (filters.corpusId) params.set('corpus', filters.corpusId);
  if (filters.state) params.set('etat', filters.state);
  if (page > 1) params.set('page', String(page));
  if (size !== DEFAULT_LIST_PAGE_SIZE) params.set('par', String(size));
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function hasActiveFilters(filters: LibraryFilters): boolean {
  return Boolean(filters.query || filters.corpusId || filters.state);
}

/** Lignes par page de la Bibliothèque. */
export function librarySize(filters: LibraryFilters): number {
  return filters.size ?? DEFAULT_LIST_PAGE_SIZE;
}
