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
  /** Accueil et questions propres à cette page : des projets à chiffrer, pas de simples renseignements (P6.40). Elles remplacent celles du corpus. */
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
    welcome: 'Bonjour ! Qui part, quand, et avec quel budget ?',
    questions: [
      'Une semaine tout compris en juillet, 2 adultes et un enfant de 8 ans, 3 200 € ?',
      'Notre voyage de noces en juin, au bord de l’eau, 5 000 € pour deux ?',
      'La Thaïlande à deux en février : quel total avec l’assurance annulation ?',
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
    welcome: 'Bonjour ! Donnez-moi les dimensions, je chiffre votre chantier.',
    questions: [
      'Une cloison de 6 m sur 2,50 m : tout le matériel, et combien au total ?',
      '80 m² de combles à isoler : laine de verre ou ouate, quel budget pour chacune ?',
      'Ma chambre est bruyante : quelle cloison de 4 m contre le bruit, et à quel prix ?',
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
    welcome: 'Bonjour ! Quelle tenue, pour quelle occasion ?',
    questions: [
      'Je reprends le bureau : une tenue complète pour femme, à moins de 300 € ?',
      'Homme, 86 cm de tour de taille : un jean, une chemise et une ceinture, quel total ?',
      'Un cadeau chaud et doux pour ma mère, 80 € livraison comprise ?',
    ],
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
    welcome: 'Bonjour ! Pour qui, et pour quels trajets ?',
    questions: [
      'Trois enfants de 3, 5 et 8 ans : quels vélos, avec les casques, et pour combien ?',
      '30 km par jour pour aller au travail : quel vélo électrique, combien de recharges ?',
      'Je mesure 1,82 m : un VTT avec casque et éclairage, pour moins de 1 200 € ?',
    ],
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
    welcome: 'Bonjour ! Décrivez l’endroit, je m’occupe du reste.',
    questions: [
      'Une haie persistante de 15 m : combien de plants, de terreau, et quel budget ?',
      'Pièce sombre et un chat à la maison : quelle plante, avec pot et terreau, pour 60 € ?',
      'Un balcon plein sud fleuri tout l’été, sans arroser souvent, pour 80 € ?',
    ],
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
    welcome: 'Bonjour ! Racontez-moi votre sortie, je prépare le sac.',
    questions: [
      '3 jours de trek à deux en montagne : tout l’équipement, son poids et son prix ?',
      'Première randonnée sous la pluie : comment m’équiper pour moins de 350 € ?',
      'Un week-end sous la tente à deux : louer ou acheter, quelle différence ?',
    ],
    example: {
      question: 'La tente la plus légère pour deux ?',
      answer: 'Je vous conseille la **tente ultralégère de 1,6 kg** à 379 €. Plus économique : 189 € pour 2,4 kg.',
      refs: ['VM-TE-UL2', 'VM-TE-DT2'],
    },
  },
];
