// Ajout de pages « Tout le site » en cours (docs/roadmap.md item 50) : l'ajout est piloté par le navigateur, page par page.
// La liste des pages restantes est gardée sur l'appareil pour pouvoir reprendre après un rechargement ou une fermeture.

export interface PendingSiteImport {
  /** Pages qui restent à ajouter, dans l'ordre. */
  remaining: string[];
  /** Pages déjà traitées (ajoutées ou en échec). */
  done: number;
  /** Nombre total de pages choisies au départ. */
  total: number;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const pendingSiteImportKey = (chatbotId: string) => `corpus-site-import:${chatbotId}`;

/** L'ajout interrompu de ce corpus, ou null (rien en cours, ou valeur illisible, alors effacée). */
export function readPendingSiteImport(store: Store, chatbotId: string): PendingSiteImport | null {
  const key = pendingSiteImportKey(chatbotId);
  let raw: string | null;
  try {
    raw = store.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingSiteImport>;
    const remaining = Array.isArray(value.remaining) ? value.remaining.filter((u): u is string => typeof u === 'string') : [];
    const done = typeof value.done === 'number' && value.done >= 0 ? Math.floor(value.done) : 0;
    const total = typeof value.total === 'number' && value.total >= done + remaining.length ? Math.floor(value.total) : done + remaining.length;
    if (remaining.length === 0) {
      store.removeItem(key);
      return null;
    }
    return { remaining, done, total };
  } catch {
    store.removeItem(key);
    return null;
  }
}

/** Garde l'état ; une liste vide efface l'entrée. Un stockage plein ou bloqué n'empêche pas l'ajout. */
export function savePendingSiteImport(store: Store, chatbotId: string, value: PendingSiteImport): void {
  try {
    if (value.remaining.length === 0) store.removeItem(pendingSiteImportKey(chatbotId));
    else store.setItem(pendingSiteImportKey(chatbotId), JSON.stringify(value));
  } catch {
    // Navigation privée stricte ou stockage plein : l'ajout continue, seule la reprise sera impossible.
  }
}

export function clearPendingSiteImport(store: Store, chatbotId: string): void {
  try {
    store.removeItem(pendingSiteImportKey(chatbotId));
  } catch {
    // Rien à faire.
  }
}
