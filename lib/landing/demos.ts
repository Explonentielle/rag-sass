// Démos publiques (roadmap V2 P2.1, P2.2, P6.40) : six corpus remplis de catalogues
// inventés (dossier demo/), essayables sans compte dans les cartes de l'accueil (P6.43).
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
  {
    id: 'mode',
    corpusId: '2103530a-c17c-4085-a3c8-ca03dace5dc5',
    shop: 'maison-linnea',
    sector: 'Boutique de vêtements',
    pitch: '50 vêtements, chaussures et accessoires, guide des tailles et conditions de retour. Il conseille la taille, propose ce qui va avec et repère les promotions.',
  },
  {
    id: 'cycles',
    corpusId: 'cee013fa-025a-40d9-b60e-ea8ffeb8b993',
    shop: 'cycles-marlo',
    sector: 'Magasin de vélos',
    pitch: '50 vélos, accessoires et prestations d’atelier, guide des tailles et fiche des vélos électriques. Il choisit la taille du cadre et chiffre l’équipement complet.',
  },
  {
    id: 'jardinerie',
    corpusId: 'c431e139-b47a-45a6-86b1-cc23e150221d',
    shop: 'serres-de-florelle',
    sector: 'Jardinerie',
    pitch: '50 plantes, semences et fournitures, guides d’arrosage et de plantation. Il tient compte de la lumière, des animaux et calcule les plants d’une haie.',
  },
  {
    id: 'sport',
    corpusId: 'f2e1ac73-3ded-4ab2-a613-6d4ca04f1511',
    shop: 'vertimont',
    sector: 'Boutique de plein air',
    pitch: '50 articles de randonnée, trek, trail et escalade, guides techniques et location. Il prépare l’équipement d’une sortie et le chiffre ligne par ligne.',
  },
];
