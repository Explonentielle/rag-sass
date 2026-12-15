import type { WidgetAppearance } from '@/lib/chat/widgetAppearance';

// Démos publiques (roadmap V2 P2.1, P2.2) : deux corpus remplis de catalogues
// inventés (demo/voyage, demo/materiaux), essayables sans compte sur /demos.
// Leur présentation est fixée ici pour ne pas dépendre de réglages en base.

export interface PublicDemo {
  id: string;
  corpusId: string;
  sector: string;
  pitch: string;
  appearance: WidgetAppearance;
}

export const PUBLIC_DEMOS: PublicDemo[] = [
  {
    id: 'voyage',
    corpusId: '439ad56f-0697-48dc-b764-6a2c128a61b3',
    sector: 'Agence de voyage',
    pitch: '63 voyages et options, conditions de vente, formalités et meilleures saisons. Il filtre par budget, zone et dates de départ, et calcule un total famille.',
    appearance: {
      botName: 'Escales Lumière',
      logoUrl: null,
      welcomeMessage:
        'Bonjour ! Je suis le conseiller d’Escales Lumière, une agence de démonstration. Dites-moi où et quand vous aimeriez partir, avec votre budget : je vous propose les voyages qui conviennent.',
      suggestedQuestions: [
        'Un circuit en Asie à moins de 2 000 € en février ?',
        'Un séjour au soleil en juillet au départ de Paris ?',
        'Combien pour 2 adultes et un enfant de 8 ans à Majorque ?',
        'Quels papiers pour le Japon ?',
      ],
      showBranding: false,
    },
  },
  {
    id: 'materiaux',
    corpusId: '61c91475-e40f-407a-bf0e-4cb755c1da1f',
    sector: 'Négoce de matériaux',
    pitch: '64 produits, fiches techniques et guides de chantier. Il calcule les quantités d’un chantier, chiffre le total, vérifie le stock et signale les limites d’emploi.',
    appearance: {
      botName: 'Comptoir Verdel',
      logoUrl: null,
      welcomeMessage:
        'Bonjour ! Je suis le conseiller technique du Comptoir Verdel, un négoce de démonstration. Décrivez votre chantier : je trouve les produits, calcule les quantités et vérifie le stock.',
      suggestedQuestions: [
        'Matériel et prix pour une cloison de 5 m sur 2,50 m ?',
        'Quelle plaque pour une douche à l’italienne ?',
        'Quel isolant contre la chaleur sous les toits ?',
        'Quels isolants biosourcés avez-vous en stock ?',
      ],
      showBranding: false,
    },
  },
];
