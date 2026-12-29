// Démos publiques (roadmap V2 P2.1, P2.2) : deux corpus remplis de catalogues
// inventés (demo/voyage, demo/materiaux), essayables sans compte dans les cartes de l'accueil (P6.43).
// Nom du bot, accueil et questions suggérées : réglages de chaque corpus, lus par la page.

export interface PublicDemo {
  id: string;
  corpusId: string;
  /** Catalogue de lib/landing/demoCatalogs.ts (pages produit). */
  shop: string;
  sector: string;
  pitch: string;
}

export const PUBLIC_DEMOS: PublicDemo[] = [
  {
    id: 'voyage',
    corpusId: '439ad56f-0697-48dc-b764-6a2c128a61b3',
    shop: 'escales-lumiere',
    sector: 'Agence de voyage',
    pitch: '63 voyages et options, conditions de vente, formalités et meilleures saisons. Il filtre par budget, zone et dates de départ, et calcule un total famille.',
  },
  {
    id: 'materiaux',
    corpusId: '61c91475-e40f-407a-bf0e-4cb755c1da1f',
    shop: 'comptoir-verdel',
    sector: 'Négoce de matériaux',
    pitch: '64 produits, fiches techniques et guides de chantier. Il calcule les quantités d’un chantier, chiffre le total, vérifie le stock et signale les limites d’emploi.',
  },
];
