// Exemples de la page d'accueil (roadmap V2 P6.39) : entreprises et produits fictifs, réponses écrites d'avance.
// Avec demoId, la case ouvre un vrai corpus de démonstration (roadmap V2 P6.40), et l'exemple reprend une réponse réelle,
// abrégée. Ces cases passent en premier ; la première s'affiche avec son exemple, les autres à zéro.

/** brand-500 : ChatWidget attend une couleur, pas une classe. */
export const LANDING_ACCENT = '#3447d9';

export interface MetierProduct {
  image: string;
  name: string;
  price: string;
  availability: string;
  /** Page produit, pour les catalogues de démonstration qui en ont une. */
  url?: string;
}

export interface Metier {
  id: string;
  label: string;
  /** Corpus de démonstration de lib/landing/demos.ts, quand il existe. */
  demoId?: string;
  image: string;
  question: string;
  /** Le passage entre ** est mis en gras. */
  answer: string;
  sources: string;
  products: MetierProduct[];
}

const image = (name: string) => `/landing/metiers/${name}.svg`;

export const METIERS: Metier[] = [
  {
    id: 'materiaux',
    label: 'Matériaux',
    demoId: 'materiaux',
    image: image('plaque'),
    question: '12 plaques BA13 et 2 sacs d’enduit, ça fait combien ?',
    answer:
      'Le total est de **143,00 € HT**, soit 171,60 € TTC : 12 plaques à 8,60 € et 2 sacs d’enduit à 19,90 €. Les deux sont en stock.',
    sources: 'fiches produit, conditions de vente',
    products: [
      { image: image('plaque'), name: 'Plaque Gypsia BA13 standard 2,50 m', price: '8,60 €', availability: 'En stock', url: '/demos/comptoir-verdel/CV-PL-BA13-250' },
      { image: image('sac-enduit'), name: 'Enduit à joint Lissenduit prise 2 h', price: '19,90 €', availability: 'En stock', url: '/demos/comptoir-verdel/CV-JT-ENDP2' },
    ],
  },
  {
    id: 'voyages',
    label: 'Voyages',
    demoId: 'voyage',
    image: image('plage'),
    question: 'Un circuit en Asie en février à moins de 2 000 € ?',
    answer:
      '**Thaïlande, temples et îles** part de Paris le 8 février 2027 : 14 jours à 1 990 € par personne. Le Rajasthan est l’option la moins chère, départ le 12 février.',
    sources: 'fiches des circuits, meilleure saison par destination',
    products: [
      { image: image('plage'), name: 'Thaïlande, temples et îles', price: '1 990 €', availability: 'Disponible', url: '/demos/escales-lumiere/EL-THA-01' },
      { image: image('rajasthan'), name: 'Rajasthan des maharajas', price: '1 790 €', availability: 'Disponible', url: '/demos/escales-lumiere/EL-IND-01' },
    ],
  },
  {
    id: 'librairie',
    label: 'Librairie',
    image: image('livres'),
    question: 'Un roman policier pour un ado de 13 ans ?',
    answer: 'Deux romans policiers conviennent dès 12 ans. **Le Phare sans gardien** est court et se lit vite, idéal pour commencer.',
    sources: 'catalogue, avis des libraires',
    products: [
      { image: image('roman-phare'), name: 'Le Phare sans gardien', price: '7,90 €', availability: 'En stock' },
      { image: image('roman-minuit'), name: 'Minuit au collège', price: '8,50 €', availability: 'En stock' },
    ],
  },
  {
    id: 'cycles',
    label: 'Cycles',
    image: image('velo'),
    question: 'Un vélo de ville si je mesure 1,60 m ?',
    answer: 'La **taille S** convient de 1,55 à 1,65 m. Le City 3 est le plus léger ; le City 7 est plus à l’aise en côte.',
    sources: 'catalogue, guide des tailles',
    products: [
      { image: image('velo'), name: 'City 3, taille S', price: '549 €', availability: 'En stock' },
      { image: image('velo-rouge'), name: 'City 7, taille S', price: '689 €', availability: 'En stock' },
    ],
  },
  {
    id: 'jardinerie',
    label: 'Jardinerie',
    image: image('plante'),
    question: 'Une plante qui supporte l’ombre ?',
    answer:
      'L’**aspidistra** est la plus tolérante : peu de lumière, un arrosage par semaine. La sansevière demande un peu plus de clarté.',
    sources: 'catalogue, fiches d’entretien',
    products: [
      { image: image('plante'), name: 'Aspidistra', price: '24,90 €', availability: 'En stock' },
      { image: image('sanseviere'), name: 'Sansevière', price: '19,90 €', availability: 'En stock' },
    ],
  },
  {
    id: 'mobilier',
    label: 'Mobilier',
    image: image('fauteuil'),
    question: 'Un fauteuil de moins de 75 cm de large ?',
    answer:
      'Deux fauteuils passent. L’**Oslo** est le plus étroit, à 68 cm. Le tissu du Lima se déhousse et se lave en machine.',
    sources: 'catalogue, notices d’entretien',
    products: [
      { image: image('fauteuil'), name: 'Fauteuil Oslo', price: '320 €', availability: 'En stock' },
      { image: image('fauteuil-bleu'), name: 'Fauteuil Lima', price: '389 €', availability: 'En stock' },
    ],
  },
  {
    id: 'pieces',
    label: 'Pièces',
    image: image('roue'),
    question: 'Une roue pour ma tondeuse de 2019 ?',
    answer:
      'La **roue avant de 200 mm** est compatible avec les modèles de 2017 à 2022. Pour l’arrière, il faut celle de 250 mm.',
    sources: 'catalogue, table de compatibilité',
    products: [
      { image: image('roue'), name: 'Roue avant 200 mm', price: '18,50 €', availability: 'En stock' },
      { image: image('roue-arriere'), name: 'Roue arrière 250 mm', price: '24,90 €', availability: 'En stock' },
    ],
  },
  {
    id: 'sport',
    label: 'Sport',
    image: image('tente'),
    question: 'Une tente légère, moins de 250 € ?',
    answer:
      'L’**Ultralight Solo** pèse 1,1 kg pour 249 €. Pour deux personnes, la Dôme Trek 2 est en promotion, mais pèse 2,4 kg.',
    sources: 'catalogue de la boutique',
    products: [
      { image: image('tente'), name: 'Tente Ultralight Solo', price: '249 €', availability: 'En stock' },
      { image: image('tente-deux-places'), name: 'Tente Dôme Trek 2', price: '189 €', availability: 'En stock' },
    ],
  },
  {
    id: 'cadeaux',
    label: 'Cadeaux',
    image: image('coffret'),
    question: 'Un cadeau à moins de 40 € ?',
    answer:
      'Deux idées dans votre budget, toutes deux en stock. Le **coffret gourmand** est déjà emballé, prêt à offrir.',
    sources: 'catalogue, sélection de Noël',
    products: [
      { image: image('coffret'), name: 'Coffret gourmand', price: '34,00 €', availability: 'En stock' },
      { image: image('plante'), name: 'Plante et son pot', price: '24,90 €', availability: 'En stock' },
    ],
  },
];
