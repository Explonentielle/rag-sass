// Photo d'un corpus sur ses cartes (roadmap V2 P6.49, colonne `cover` de la migration 0084).

const GALLERY_PREFIX = 'galerie:';

/** Photos fournies, dans public/landing/photos. */
export const COVER_GALLERY = [
  { id: 'bureau', label: 'Bureau' },
  { id: 'solaire', label: 'Toit solaire' },
  { id: 'salon', label: 'Salon' },
  { id: 'canape', label: 'Canapé' },
  { id: 'mode', label: 'Vêtements' },
  { id: 'velo', label: 'Vélo' },
  { id: 'plante', label: 'Plante' },
  { id: 'serre', label: 'Serre' },
  { id: 'randonnee', label: 'Randonnée' },
  { id: 'mer', label: 'Mer' },
] as const;

export function galleryPhoto(id: string): string {
  return `/landing/photos/${id}.jpg`;
}

/** Valeur à enregistrer pour une photo de la galerie ; null si elle n'existe pas. */
export function galleryCover(id: unknown): string | null {
  return COVER_GALLERY.some((p) => p.id === id) ? `${GALLERY_PREFIX}${id}` : null;
}

/** Fichier envoyé pour ce corpus : la colonne est modifiable par un membre, un chemin d'un autre corpus est ignoré. */
export function ownCoverPath(corpusId: string, cover: string | null | undefined): string | null {
  return cover?.startsWith(`${corpusId}/`) ? cover : null;
}

/** Adresse de la photo ; null sans photo ou si la valeur n'est pas reconnue. */
export function coverUrl(corpusId: string, cover: string | null | undefined, publicUrl: (path: string) => string | null): string | null {
  if (!cover) return null;
  if (cover.startsWith(GALLERY_PREFIX)) {
    const id = cover.slice(GALLERY_PREFIX.length);
    return galleryCover(id) ? galleryPhoto(id) : null;
  }
  const path = ownCoverPath(corpusId, cover);
  return path && publicUrl(path);
}
