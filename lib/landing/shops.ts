// Cartes superposées de la page d'accueil (roadmap V2 P6.43) : une photo et un vrai corpus de démonstration par commerce.
// Ajouter une carte : une entrée ici, le corpus dans lib/landing/demos.ts, la photo dans public/landing/photos.

/** brand-500 : ChatWidget attend une couleur, pas une classe. */
export const LANDING_ACCENT = '#3447d9';

export interface LandingShop {
  id: string;
  label: string;
  /** Corpus de lib/landing/demos.ts. */
  demoId: string;
  photo: string;
  photoAlt: string;
  /** Accueil et questions propres à cette page, en mots de tous les jours : elles remplacent celles du corpus. */
  welcome: string;
  questions: string[];
  /** Montré si le corpus ne peut pas répondre ; le passage entre ** est mis en gras, les produits viennent du catalogue. */
  example: { question: string; answer: string; refs: string[] };
}

export const LANDING_SHOPS: LandingShop[] = [
  {
    id: 'voyages',
    label: 'Voyages',
    demoId: 'voyage',
    photo: '/landing/photos/mer.jpg',
    photoAlt: 'Barque traditionnelle sur une mer turquoise, au pied de falaises',
    welcome: 'Bonjour ! Où aimeriez-vous partir ?',
    questions: [
      'Un séjour au soleil en juillet, au départ de Paris ?',
      'La Thaïlande en février, ça coûte combien ?',
      'Faut-il un visa pour le Japon ?',
    ],
    example: {
      question: 'Un séjour au soleil en juillet, au départ de Paris ?',
      answer: 'Je vous conseille **Zanzibar** : 9 jours tout compris, départ chaque samedi. Bali est plus long, 13 jours.',
      refs: ['EL-ZAN-01', 'EL-BAL-01'],
    },
  },
  {
    id: 'materiaux',
    label: 'Matériaux',
    demoId: 'materiaux',
    photo: '/landing/photos/salon.jpg',
    photoAlt: 'Salon rénové avec un mur en brique et un canapé',
    welcome: 'Bonjour ! Quel est votre projet ?',
    questions: [
      '12 plaques de plâtre standard et 2 sacs d’enduit à joint, ça fait combien ?',
      'Quelle est votre laine de verre la moins chère ?',
      'Livrez-vous à domicile ?',
    ],
    example: {
      question: '12 plaques de plâtre standard et 2 sacs d’enduit à joint, ça fait combien ?',
      answer: '**143,00 € HT**, soit 171,60 € TTC. Les deux produits sont en stock.',
      refs: ['CV-PL-BA13-250', 'CV-JT-ENDP2'],
    },
  },
];
