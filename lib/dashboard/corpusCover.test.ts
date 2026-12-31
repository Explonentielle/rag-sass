import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COVER_GALLERY, coverUrl, galleryCover, galleryPhoto, ownCoverPath } from './corpusCover';

const publicUrl = (path: string) => `https://stockage/${path}`;

describe('photo d’un corpus', () => {
  it('a un fichier pour chaque photo de la galerie', () => {
    for (const p of COVER_GALLERY) expect(existsSync(`public${galleryPhoto(p.id)}`), p.id).toBe(true);
  });

  it('n’accepte que les photos de la galerie', () => {
    expect(galleryCover('solaire')).toBe('galerie:solaire');
    for (const bad of ['../secret', '', null, 3]) expect(galleryCover(bad)).toBeNull();
    expect(coverUrl('c1', 'galerie:../secret', publicUrl)).toBeNull();
  });

  it('donne l’adresse d’une photo fournie ou envoyée', () => {
    expect(coverUrl('c1', 'galerie:solaire', publicUrl)).toBe('/landing/photos/solaire.jpg');
    expect(coverUrl('c1', 'c1/a.jpg', publicUrl)).toBe('https://stockage/c1/a.jpg');
    expect(coverUrl('c1', null, publicUrl)).toBeNull();
  });

  it('ignore le fichier d’un autre corpus, qui serait sinon affiché puis supprimé', () => {
    expect(coverUrl('c1', 'c2/a.jpg', publicUrl)).toBeNull();
    expect(ownCoverPath('c1', 'c2/a.jpg')).toBeNull();
    expect(ownCoverPath('c1', 'c1/a.jpg')).toBe('c1/a.jpg');
    expect(ownCoverPath('c1', 'galerie:mer')).toBeNull();
  });
});
