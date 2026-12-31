// Cartes superposées de la page d'accueil (roadmap V2 P6.43) : une photo et un vrai corpus de démonstration par commerce.
// Ajouter une carte : une entrée ici, le corpus dans lib/landing/demos.ts, la photo dans public/landing/photos.

import { PUBLIC_DEMOS } from './demos';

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

/** Photo de la carte d'accueil d'un corpus de démonstration ; null pour tout autre corpus. */
export function demoPhoto(corpusId: string): string | null {
  const demo = PUBLIC_DEMOS.find((d) => d.corpusId === corpusId);
  return LANDING_SHOPS.find((s) => s.demoId === demo?.id)?.photo ?? null;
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
  {
    id: 'mode',
    label: 'Mode',
    demoId: 'mode',
    photo: '/landing/photos/mode.jpg',
    photoAlt: 'Portant de vêtements colorés dans une boutique',
    welcome: 'Bonjour ! Que cherchez-vous aujourd’hui ?',
    questions: ['Un pull chaud pour homme, moins de 100 € ?', 'Quelle taille de jean pour 70 cm de tour de taille ?', 'Quels articles sont en promotion ?'],
    example: {
      question: 'Un pull chaud pour homme, moins de 100 € ?',
      answer: 'Je vous conseille le **pull camionneur en laine** à 99 €, du M au XXL. Plus fin : le pull en mérinos à 89 €.',
      refs: ['ML-PU-04', 'ML-PU-01'],
    },
  },
  {
    id: 'cycles',
    label: 'Vélos',
    demoId: 'cycles',
    photo: '/landing/photos/velo.jpg',
    photoAlt: 'Vélo de ville bleu appuyé contre un mur de briques',
    welcome: 'Bonjour ! Pour quels trajets cherchez-vous un vélo ?',
    questions: ['Un vélo électrique pour aller au travail, je mesure 1,72 m ?', 'Quel vélo pour un enfant de 7 ans ?', 'Combien coûte une révision ?'],
    example: {
      question: 'Un vélo électrique pour aller au travail, je mesure 1,72 m ?',
      answer: 'Je vous conseille le **vélo électrique de ville en taille M** à 1 690 € : 70 km d’autonomie, en stock.',
      refs: ['CM-AE-CM', 'CM-AE-PLI'],
    },
  },
  {
    id: 'jardinerie',
    label: 'Jardin',
    demoId: 'jardinerie',
    photo: '/landing/photos/serre.jpg',
    photoAlt: 'Grande serre vitrée au bord d’un bassin',
    welcome: 'Bonjour ! Où va vivre votre future plante ?',
    questions: ['Une plante pour une pièce sombre, sans danger pour mon chat ?', 'Combien de photinias pour une haie de 10 m ?', 'Une plante facile, j’oublie souvent d’arroser ?'],
    example: {
      question: 'Une plante pour une pièce sombre, sans danger pour mon chat ?',
      answer: 'Je vous conseille l’**aspidistra** à 24,90 € : elle aime l’ombre et ne craint rien pour les chats.',
      refs: ['SF-IN-ASP', 'SF-IN-KEN'],
    },
  },
  {
    id: 'sport',
    label: 'Plein air',
    demoId: 'sport',
    photo: '/landing/photos/randonnee.jpg',
    photoAlt: 'Randonneurs avec leurs sacs à dos sur un sentier de montagne',
    welcome: 'Bonjour ! Quelle sortie préparez-vous ?',
    questions: ['Quel sac de couchage pour la montagne cet été ?', 'La tente la plus légère pour deux ?', 'Louez-vous des tentes ?'],
    example: {
      question: 'La tente la plus légère pour deux ?',
      answer: 'Je vous conseille la **tente ultralégère de 1,6 kg** à 379 €. Plus économique : 189 € pour 2,4 kg.',
      refs: ['VM-TE-UL2', 'VM-TE-DT2'],
    },
  },
];
