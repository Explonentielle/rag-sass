// Catalogue inventé du négoce de démonstration « Comptoir Verdel » (roadmap V2 P2.2).
// node demo/materiaux/build-catalogue.mjs → demo/materiaux/catalogue.csv
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const COLUMNS = ['Nom', 'Référence', 'Famille', 'Marque', 'Format', 'Épaisseur', 'Lambda', 'Résistance thermique', 'Certification', 'Prix HT', 'Unité de vente', 'Stock', 'Description'];

// Isolant : résistance thermique R = épaisseur / lambda, arrondie au 0,05 inférieur comme sur les certificats.
const r = (mm, lambda) => (Math.floor((mm / 1000 / lambda) * 20) / 20).toFixed(2).replace('.', ',');
const iso = (nom, ref, famille, marque, format, mm, lambda, certif, prix, unite, stock, desc) => [
  nom, ref, famille, marque, format, `${mm} mm`, String(lambda).replace('.', ','), r(mm, lambda), certif, prix, unite, stock, desc,
];
const art = (nom, ref, famille, marque, format, epaisseur, certif, prix, unite, stock, desc) => [
  nom, ref, famille, marque, format, epaisseur, '', '', certif, prix, unite, stock, desc,
];

const ROWS = [
  // Laine de verre
  iso('Laine de verre Nordisol 100 mm kraft', 'CV-LV-100K', 'Laine de verre', 'Nordisol', 'Rouleau 1,20 x 5,50 m', 100, 0.035, 'ACERMI, CE', '6,90 €', 'le m²', 'En stock', 'Rouleau revêtu d’un kraft pare-vapeur, pour les combles aménagés et les rampants entre chevrons. Se découpe au couteau.'),
  iso('Laine de verre Nordisol 200 mm kraft', 'CV-LV-200K', 'Laine de verre', 'Nordisol', 'Rouleau 1,20 x 2,70 m', 200, 0.035, 'ACERMI, CE', '11,40 €', 'le m²', 'En stock', 'Pour les combles perdus en une couche ou en deuxième couche croisée sous rampants. Kraft côté chauffé.'),
  iso('Laine de verre Nordisol 240 mm nue', 'CV-LV-240N', 'Laine de verre', 'Nordisol', 'Rouleau 1,20 x 2,40 m', 240, 0.04, 'ACERMI, CE', '9,80 €', 'le m²', 'En stock', 'Rouleau sans revêtement, économique, à dérouler sur le plancher des combles perdus.'),
  iso('Laine de verre Nordisol panneau 45 mm', 'CV-LV-045P', 'Laine de verre', 'Nordisol', 'Panneau 1,35 x 0,60 m', 45, 0.032, 'ACERMI, CE', '5,20 €', 'le m²', 'En stock', 'Panneau semi-rigide pour doublage sur ossature métallique ou isolation phonique de cloison de 72 mm.'),
  iso('Laine de verre Nordisol panneau 120 mm', 'CV-LV-120P', 'Laine de verre', 'Nordisol', 'Panneau 1,35 x 0,60 m', 120, 0.032, 'ACERMI, CE', '10,90 €', 'le m²', 'En stock', 'Panneau semi-rigide pour isolation des murs par l’intérieur derrière une contre-cloison sur ossature.'),
  iso('Laine de verre Nordisol 160 mm kraft', 'CV-LV-160K', 'Laine de verre', 'Nordisol', 'Rouleau 1,20 x 3,40 m', 160, 0.032, 'ACERMI, CE', '10,40 €', 'le m²', 'Sur commande', 'Haute performance pour les rampants de faible hauteur. Délai de 5 à 8 jours ouvrés.'),
  ['Laine de verre à souffler Nordisol', 'CV-LV-VRAC', 'Laine de verre', 'Nordisol', 'Sac 16,6 kg (vrac)', '', '0,045', '', 'ACERMI, CE', '21,50 €', 'le sac', 'En stock', 'Flocons pour combles perdus, posés à la souffleuse (location possible au comptoir). Environ 4,4 m² par sac pour R = 7.'],
  // Laine de roche
  iso('Laine de roche Rocalys 100 mm', 'CV-LR-100', 'Laine de roche', 'Rocalys', 'Panneau 1,35 x 0,60 m', 100, 0.034, 'ACERMI, CE', '13,20 €', 'le m²', 'En stock', 'Panneau semi-rigide incombustible (A1), très bon affaiblissement acoustique. Murs, cloisons et rampants.'),
  iso('Laine de roche Rocalys 140 mm', 'CV-LR-140', 'Laine de roche', 'Rocalys', 'Panneau 1,35 x 0,60 m', 140, 0.034, 'ACERMI, CE', '18,40 €', 'le m²', 'En stock', 'Murs à ossature bois et rampants, incombustible. Se coupe à la scie à isolant.'),
  iso('Laine de roche Rocalys rigide toiture 80 mm', 'CV-LR-080R', 'Laine de roche', 'Rocalys', 'Panneau 1,20 x 1,00 m', 80, 0.038, 'ACERMI, CE', '21,90 €', 'le m²', 'Sur commande', 'Panneau rigide haute densité pour toiture-terrasse sous étanchéité. Délai de 8 jours ouvrés.'),
  iso('Laine de roche Rocalys 200 mm rouleau', 'CV-LR-200', 'Laine de roche', 'Rocalys', 'Rouleau 1,00 x 3,00 m', 200, 0.04, 'ACERMI, CE', '12,60 €', 'le m²', 'En stock', 'Rouleau pour combles perdus, incombustible, recommandé près des conduits de cheminée (avec écart au feu).'),
  // Fibre de bois
  iso('Fibre de bois Verdalis flex 100 mm', 'CV-FB-100', 'Fibre de bois', 'Verdalis', 'Panneau 1,22 x 0,575 m', 100, 0.038, 'ACERMI, CE, Biosourcé', '19,80 €', 'le m²', 'En stock', 'Panneau souple biosourcé, bon confort d’été grâce à sa densité. Rampants, murs et cloisons. Découpe à la scie égoïne.'),
  iso('Fibre de bois Verdalis flex 145 mm', 'CV-FB-145', 'Fibre de bois', 'Verdalis', 'Panneau 1,22 x 0,575 m', 145, 0.038, 'ACERMI, CE, Biosourcé', '27,90 €', 'le m²', 'En stock', 'Pour les rampants de combles aménagés : protège de la chaleur l’été, et de l’hiver.'),
  iso('Fibre de bois Verdalis flex 200 mm', 'CV-FB-200', 'Fibre de bois', 'Verdalis', 'Panneau 1,22 x 0,575 m', 200, 0.038, 'ACERMI, CE, Biosourcé', '37,60 €', 'le m²', 'Rupture', 'Isolation des murs à ossature bois et des combles. Réapprovisionnement prévu sous 3 semaines ; en attendant, deux couches de 100 mm.'),
  iso('Fibre de bois Verdalis rigide 60 mm', 'CV-FB-060R', 'Fibre de bois', 'Verdalis', 'Panneau 2,50 x 0,60 m', 60, 0.043, 'ACERMI, CE, Biosourcé', '24,50 €', 'le m²', 'Sur commande', 'Panneau rigide rainuré, pare-pluie, posé sur les chevrons par l’extérieur (sarking). Délai de 10 jours ouvrés.'),
  // Ouate de cellulose
  ['Ouate de cellulose Cellouat en vrac', 'CV-OC-VRAC', 'Ouate de cellulose', 'Cellouat', 'Sac 12,5 kg (vrac)', '', '0,039', '', 'ACERMI, CE, Biosourcé', '14,90 €', 'le sac', 'En stock', 'Papier recyclé traité, soufflé ou déversé à la main dans les combles perdus. Environ 1,5 m² par sac pour R = 7, tassement compris.'],
  iso('Ouate de cellulose Cellouat panneau 100 mm', 'CV-OC-100', 'Ouate de cellulose', 'Cellouat', 'Panneau 1,20 x 0,60 m', 100, 0.04, 'ACERMI, CE, Biosourcé', '16,80 €', 'le m²', 'En stock', 'Panneau semi-rigide biosourcé pour murs et rampants, bon déphasage en été.'),
  // Polystyrène expansé
  iso('Polystyrène Isopolis sol 60 mm', 'CV-PSE-060', 'Polystyrène expansé', 'Isopolis', 'Panneau 1,20 x 0,60 m', 60, 0.038, 'ACERMI, CE', '7,40 €', 'le m²', 'En stock', 'Isolation sous chape ou sous dalle, résistant à la compression. Ne pas laisser exposé.'),
  iso('Polystyrène graphité Isopolis 100 mm', 'CV-PSE-100G', 'Polystyrène expansé', 'Isopolis', 'Panneau 1,20 x 0,60 m', 100, 0.031, 'ACERMI, CE', '14,20 €', 'le m²', 'En stock', 'Isolation thermique par l’extérieur sous enduit. Le graphite améliore le lambda.'),
  iso('Polystyrène Isopolis 120 mm', 'CV-PSE-120', 'Polystyrène expansé', 'Isopolis', 'Panneau 1,20 x 0,60 m', 120, 0.038, 'ACERMI, CE', '13,90 €', 'le m²', 'Sur commande', 'Isolation thermique par l’extérieur, version blanche économique. Délai de 6 jours ouvrés.'),
  // Polyuréthane
  iso('Polyuréthane Thermazur 80 mm', 'CV-PU-080', 'Polyuréthane', 'Thermazur', 'Panneau 1,20 x 1,00 m', 80, 0.022, 'ACERMI, CE', '22,40 €', 'le m²', 'En stock', 'Très performant pour une faible épaisseur : sous chape, plancher chauffant. Parements aluminium.'),
  iso('Polyuréthane Thermazur 100 mm', 'CV-PU-100', 'Polyuréthane', 'Thermazur', 'Panneau 1,20 x 1,00 m', 100, 0.022, 'ACERMI, CE', '27,80 €', 'le m²', 'En stock', 'Sol, toiture ou murs quand la place manque. Faible confort d’été.'),
  ['Complexe de doublage Thermazur PU 80 + 10', 'CV-PU-DBL', 'Polyuréthane', 'Thermazur', 'Plaque 2,60 x 1,20 m', '90 mm', '0,022', '3,60', 'ACERMI, CE', '31,50 €', 'le m²', 'En stock', 'Plaque de plâtre de 10 mm collée sur 80 mm de polyuréthane, posée au mortier adhésif sur un mur plan. Isolation et finition en une fois.'],
  // Plaques de plâtre
  art('Plaque de plâtre Gypsia BA13 standard 2,50 m', 'CV-PL-BA13-250', 'Plaque de plâtre', 'Gypsia', 'Plaque 2,50 x 1,20 m', '12,5 mm', 'NF, CE', '8,60 €', 'la plaque', 'En stock', 'Plaque à bords amincis pour cloisons, doublages et plafonds en pièces sèches. 3 m² par plaque.'),
  art('Plaque de plâtre Gypsia BA13 standard 2,70 m', 'CV-PL-BA13-270', 'Plaque de plâtre', 'Gypsia', 'Plaque 2,70 x 1,20 m', '12,5 mm', 'NF, CE', '9,40 €', 'la plaque', 'Rupture', 'Pour les hauteurs sous plafond jusqu’à 2,70 m sans raccord. Retour prévu sous 10 jours ; en attendant, la 2,50 m avec un raccord en tête.'),
  art('Plaque de plâtre Gypsia BA13 petit format', 'CV-PL-BA13-090', 'Plaque de plâtre', 'Gypsia', 'Plaque 2,50 x 0,90 m', '12,5 mm', 'NF, CE', '6,90 €', 'la plaque', 'En stock', 'Plus légère (environ 20 kg), facile à monter seul et à faire passer dans un escalier.'),
  art('Plaque de plâtre Gypsia BA13 hydrofuge', 'CV-PL-BA13-H', 'Plaque de plâtre', 'Gypsia', 'Plaque 2,50 x 1,20 m', '12,5 mm', 'NF, CE', '12,90 €', 'la plaque', 'En stock', 'Plaque verte pour salles de bains et cuisines. Voir la fiche technique pour les zones de douche.'),
  art('Plaque de plâtre Gypsia BA13 feu', 'CV-PL-BA13-F', 'Plaque de plâtre', 'Gypsia', 'Plaque 2,50 x 1,20 m', '12,5 mm', 'NF, CE', '13,80 €', 'la plaque', 'En stock', 'Plaque rose renforcée en fibres de verre, pour gaines techniques et séparations coupe-feu.'),
  art('Plaque de plâtre Gypsia BA13 phonique', 'CV-PL-BA13-A', 'Plaque de plâtre', 'Gypsia', 'Plaque 2,50 x 1,20 m', '12,5 mm', 'NF, CE', '15,60 €', 'la plaque', 'En stock', 'Plaque bleue à haute densité pour améliorer l’isolation acoustique des cloisons entre chambres.'),
  art('Plaque de plâtre Gypsia BA13 haute dureté', 'CV-PL-BA13-D', 'Plaque de plâtre', 'Gypsia', 'Plaque 2,50 x 1,20 m', '12,5 mm', 'NF, CE', '17,20 €', 'la plaque', 'Sur commande', 'Résiste aux chocs : couloirs, chambres d’enfants, locaux recevant du public. Délai de 5 jours ouvrés.'),
  art('Plaque de plâtre Gypsia BA18 standard', 'CV-PL-BA18', 'Plaque de plâtre', 'Gypsia', 'Plaque 2,50 x 0,90 m', '18 mm', 'NF, CE', '14,40 €', 'la plaque', 'En stock', 'Plaque épaisse pour cloisons de distribution sans ossature intermédiaire ou plus rigides.'),
  art('Carreau de plâtre Gypsia 7 cm', 'CV-PL-CARR', 'Plaque de plâtre', 'Gypsia', 'Carreau 66 x 50 cm', '70 mm', 'NF, CE', '4,20 €', 'la pièce', 'En stock', 'Carreau plein pour cloisons maçonnées, collé à la colle plâtre. Environ 3 carreaux par m².'),
  // Ossature métallique
  art('Rail Ossalis R48 3 m', 'CV-OS-R48', 'Ossature métallique', 'Ossalis', 'Barre 3 m', '', 'NF, CE', '3,10 €', 'la barre', 'En stock', 'Rail en U de 48 mm fixé au sol et au plafond, reçoit les montants de la cloison de 72 mm.'),
  art('Montant Ossalis M48 2,50 m', 'CV-OS-M48-250', 'Ossature métallique', 'Ossalis', 'Barre 2,50 m', '', 'NF, CE', '3,40 €', 'la barre', 'En stock', 'Montant en C de 48 mm, posé tous les 60 cm dans les rails pour une cloison jusqu’à 2,60 m de haut.'),
  art('Montant Ossalis M48 3 m', 'CV-OS-M48-300', 'Ossature métallique', 'Ossalis', 'Barre 3 m', '', 'NF, CE', '3,95 €', 'la barre', 'En stock', 'Montant de 48 mm pour les grandes hauteurs, jusqu’à 2,90 m en simple montant.'),
  art('Rail Ossalis R70 3 m', 'CV-OS-R70', 'Ossature métallique', 'Ossalis', 'Barre 3 m', '', 'NF, CE', '4,20 €', 'la barre', 'En stock', 'Rail de 70 mm pour cloison de 98 mm, plus rigide et mieux isolée.'),
  art('Montant Ossalis M70 3 m', 'CV-OS-M70', 'Ossature métallique', 'Ossalis', 'Barre 3 m', '', 'NF, CE', '5,10 €', 'la barre', 'Sur commande', 'Montant de 70 mm pour cloison de 98 mm jusqu’à 3,40 m de haut. Délai de 4 jours ouvrés.'),
  art('Fourrure Ossalis F530 3 m', 'CV-OS-F530', 'Ossature métallique', 'Ossalis', 'Barre 3 m', '', 'NF, CE', '2,60 €', 'la barre', 'En stock', 'Profilé pour doublage de mur et plafond, fixé sur appuis ou suspentes tous les 60 cm.'),
  art('Suspente pivot Ossalis 200 mm', 'CV-OS-SUSP', 'Ossature métallique', 'Ossalis', 'Pièce', '', 'CE', '0,85 €', 'la pièce', 'En stock', 'Suspend la fourrure au plafond ou à la charpente, réglable jusqu’à 200 mm.'),
  art('Cornière d’angle Ossalis 3 m', 'CV-OS-CORN', 'Ossature métallique', 'Ossalis', 'Barre 3 m', '', 'CE', '1,90 €', 'la barre', 'En stock', 'Protège les angles saillants des plaques avant enduit.'),
  // Visserie et fixations
  art('Vis à plaque Fixara TTPC 25 mm', 'CV-VI-TTPC25', 'Visserie', 'Fixara', 'Boîte de 1 000', '', 'CE', '14,50 €', 'la boîte', 'En stock', 'Vis autoperceuses phosphatées pour fixer une plaque BA13 sur montant ou fourrure.'),
  art('Vis à plaque Fixara TTPC 35 mm', 'CV-VI-TTPC35', 'Visserie', 'Fixara', 'Boîte de 1 000', '', 'CE', '16,90 €', 'la boîte', 'En stock', 'Pour une deuxième plaque ou une plaque BA18.'),
  art('Vis métal-métal Fixara TRPF 9,5 mm', 'CV-VI-TRPF', 'Visserie', 'Fixara', 'Boîte de 1 000', '', 'CE', '18,20 €', 'la boîte', 'En stock', 'Assemble montants et rails entre eux quand la cloison doit être rigidifiée.'),
  art('Cheville à frapper Fixara 6 x 40', 'CV-VI-CHF', 'Visserie', 'Fixara', 'Boîte de 100', '', 'CE', '7,90 €', 'la boîte', 'En stock', 'Fixe les rails au sol et au plafond béton, une cheville tous les 60 cm.'),
  art('Cheville à expansion pour plaque Fixara', 'CV-VI-CHP', 'Visserie', 'Fixara', 'Boîte de 100', '', 'CE', '12,40 €', 'la boîte', 'En stock', 'Pour accrocher des charges moyennes (étagère, meuble haut) sur une plaque de plâtre, jusqu’à 25 kg par cheville.'),
  // Bandes et enduits
  art('Bande à joint papier Lissenduit 150 m', 'CV-JT-BANDE', 'Bande et enduit', 'Lissenduit', 'Rouleau 150 m', '', 'CE', '6,90 €', 'le rouleau', 'En stock', 'Bande microperforée à noyer dans l’enduit sur les joints entre plaques.'),
  art('Bande armée d’angle Lissenduit 30 m', 'CV-JT-ARMEE', 'Bande et enduit', 'Lissenduit', 'Rouleau 30 m', '', 'CE', '9,80 €', 'le rouleau', 'En stock', 'Bande renforcée de deux lames métalliques pour les angles saillants.'),
  art('Enduit à joint Lissenduit prise 2 h', 'CV-JT-ENDP2', 'Bande et enduit', 'Lissenduit', 'Sac 25 kg', '', 'CE', '19,90 €', 'le sac', 'En stock', 'Enduit en poudre à gâcher pour bandes et finition. Voir la fiche technique pour la consommation et les temps.'),
  art('Enduit à joint Lissenduit prêt à l’emploi', 'CV-JT-PAE', 'Bande et enduit', 'Lissenduit', 'Seau 25 kg', '', 'CE', '24,50 €', 'le seau', 'En stock', 'Enduit en pâte, sans mélange, pour bandes et finition. Séchage d’une nuit entre les passes.'),
  art('Enduit de lissage Lissenduit', 'CV-JT-LISS', 'Bande et enduit', 'Lissenduit', 'Sac 15 kg', '', 'CE', '18,60 €', 'le sac', 'Sur commande', 'Pour reprendre un mur abîmé avant peinture. Délai de 3 jours ouvrés.'),
  // Membranes et étanchéité à l'air
  art('Pare-vapeur hygrorégulant Vaporis', 'CV-MB-HYGRO', 'Membrane', 'Vaporis', 'Rouleau 1,50 x 50 m (75 m²)', '', 'CE', '89,00 €', 'le rouleau', 'En stock', 'Membrane posée côté chauffé, recommandée avec les isolants biosourcés. Joints à recouvrir de 10 cm et à scotcher.'),
  art('Écran sous toiture HPV Vaporis', 'CV-MB-HPV', 'Membrane', 'Vaporis', 'Rouleau 1,50 x 50 m (75 m²)', '', 'CE', '64,00 €', 'le rouleau', 'En stock', 'Écran hautement perméable à la vapeur, posé sous les tuiles ou ardoises.'),
  art('Adhésif pour membrane Vaporis 25 m', 'CV-MB-ADH', 'Membrane', 'Vaporis', 'Rouleau 25 m', '', 'CE', '12,50 €', 'le rouleau', 'En stock', 'Scotch des jonctions entre lés de pare-vapeur, pour l’étanchéité à l’air.'),
  art('Mastic d’étanchéité Vaporis 310 ml', 'CV-MB-MAST', 'Membrane', 'Vaporis', 'Cartouche 310 ml', '', 'CE', '11,90 €', 'la cartouche', 'En stock', 'Raccorde le pare-vapeur aux murs, aux fenêtres et aux traversées de gaines.'),
  // Accessoires de cloison
  art('Bande résiliente Ossalis 48 mm', 'CV-AC-RESIL', 'Accessoire de cloison', 'Ossalis', 'Rouleau 30 m', '', 'CE', '8,40 €', 'le rouleau', 'En stock', 'Collée sous les rails, elle limite la transmission des bruits par le sol et le plafond.'),
  art('Boîte d’encastrement pour plaque', 'CV-AC-BOITE', 'Accessoire de cloison', 'Fixara', 'Lot de 10', '', 'CE', '6,50 €', 'le lot', 'En stock', 'Boîtes électriques à griffes pour prises et interrupteurs dans une cloison creuse, trou de 67 mm.'),
  art('Mortier adhésif Lissenduit', 'CV-AC-MAC', 'Bande et enduit', 'Lissenduit', 'Sac 25 kg', '', 'CE', '13,90 €', 'le sac', 'En stock', 'Colle les complexes de doublage sur un mur maçonné, environ 4 kg par m².'),
  // Outillage
  art('Lève-plaque Ardomat', 'CV-OU-LEVE', 'Outillage', 'Ardomat', 'Pièce', '', '', '129,00 €', 'la pièce', 'En stock', 'Monte une plaque jusqu’à 3,50 m pour poser un plafond seul. Aussi en location : 18 € la journée.'),
  art('Cutter à plaque Ardomat', 'CV-OU-CUT', 'Outillage', 'Ardomat', 'Pièce', '', '', '9,90 €', 'la pièce', 'En stock', 'Lame rétractable renforcée pour inciser le carton des plaques.'),
  art('Scie à plaque Ardomat', 'CV-OU-SCIE', 'Outillage', 'Ardomat', 'Pièce', '', '', '12,90 €', 'la pièce', 'En stock', 'Scie à guichet pour les découpes de prises et de passages.'),
  art('Râpe à plâtre Ardomat', 'CV-OU-RAPE', 'Outillage', 'Ardomat', 'Pièce', '', '', '11,50 €', 'la pièce', 'En stock', 'Ajuste les chants des plaques après découpe.'),
  art('Couteaux à enduire Ardomat, lot de 3', 'CV-OU-COUT', 'Outillage', 'Ardomat', 'Lot de 3', '', '', '14,90 €', 'le lot', 'En stock', 'Lames inox de 10, 15 et 25 cm pour bandes et finition.'),
  art('Visseuse à plaque automatique (location)', 'CV-OU-VISS', 'Outillage', 'Ardomat', 'Location', '', '', '25,00 €', 'la journée', 'Sur commande', 'Visseuse avec chargeur de vis en bande, à réserver 48 heures à l’avance au comptoir.'),
  art('Souffleuse à isolant (location)', 'CV-OU-SOUF', 'Outillage', 'Ardomat', 'Location', '', '', '60,00 €', 'la journée', 'Sur commande', 'Pour la laine de verre ou la ouate en vrac. Prêtée gratuitement pour l’achat de 30 sacs ou plus.'),
];

// Page produit et illustration hébergées par Corpus.ai (app/demos/[shop]/[ref], public/demo) : à changer avec le nom de domaine.
const DEMO_ORIGIN = 'https://rag-sass-seven.vercel.app';
const SHOP = 'comptoir-verdel';
const ref = (row) => row[1];
const withLinks = ROWS.map((row) => [...row.slice(0, -1), `${DEMO_ORIGIN}/demos/${SHOP}/${ref(row)}`, `${DEMO_ORIGIN}/demo/${SHOP}/${ref(row)}.svg`, row[row.length - 1]]);
const HEADERS = [...COLUMNS.slice(0, -1), 'Lien', 'Image', COLUMNS[COLUMNS.length - 1]];

const quote = (v) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const csv = [HEADERS, ...withLinks].map((row) => row.map(quote).join(';')).join('\n') + '\n';
writeFileSync(fileURLToPath(new URL('./catalogue.csv', import.meta.url)), csv);
// Même catalogue en JSON pour les pages produit de la démo.
const json = withLinks.map((row) => Object.fromEntries(HEADERS.map((h, i) => [h, row[i]])));
writeFileSync(fileURLToPath(new URL('./catalogue.json', import.meta.url)), JSON.stringify(json, null, 2) + '\n');
console.log(`${ROWS.length} lignes`);
