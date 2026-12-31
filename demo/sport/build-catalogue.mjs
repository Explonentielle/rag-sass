// Catalogue inventé de la boutique de plein air de démonstration « Vertimont » (roadmap V2 P6.40).
// node demo/sport/build-catalogue.mjs → demo/sport/catalogue.csv et catalogue.json
import { writeCatalogue } from '../write-catalogue.mjs';

const COLUMNS = ['Nom', 'Référence', 'Catégorie', 'Marque', 'Activité', 'Tailles', 'Poids', 'Capacité', 'Température', 'Imperméabilité', 'Prix', 'Prix barré', 'Disponibilité'];

const p = (Nom, Référence, Catégorie, Marque, Activité, Tailles, Poids, Capacité, Température, Imperméabilité, Prix, barre, Disponibilité, Description) => ({
  Nom, Référence, Catégorie, Marque, Activité, Tailles, Poids, Capacité, Température, Imperméabilité, Prix, 'Prix barré': barre, Disponibilité, Description,
});

const ROWS = [
  // Tentes
  p('Tente Ultralight Solo', 'VM-TE-UL1', 'Tente', 'Névé', 'Trek', '', '1,1 kg', '1 place', '', '3 000 mm', '249,00 €', '', 'En stock', 'Tente monoparoi montée avec des bâtons de marche, pour le bivouac léger.'),
  p('Tente Dôme Trek 2', 'VM-TE-DT2', 'Tente', 'Vertimont', 'Trek', '', '2,4 kg', '2 places', '', '3 000 mm', '189,00 €', '229,00 €', 'En stock', 'Dôme autoportant à double toit, deux absides pour les sacs. Montage en 5 minutes.'),
  p('Tente Ultralight Duo', 'VM-TE-UL2', 'Tente', 'Névé', 'Trek', '', '1,6 kg', '2 places', '', '3 000 mm', '379,00 €', '', 'Stock limité', 'Deux portes, deux absides, arceaux en aluminium. La plus légère pour deux.'),
  p('Tente familiale Cabane 4', 'VM-TE-FA4', 'Tente', 'Vertimont', 'Camping', '', '9,8 kg', '4 places', '', '2 000 mm', '299,00 €', '', 'En stock', 'Deux chambres et un séjour où l’on tient debout (1,95 m). Pour le camping en famille.'),
  p('Tente 4 saisons Expédition 2', 'VM-TE-EX2', 'Tente', 'Névé', 'Alpinisme', '', '3,2 kg', '2 places', '', '5 000 mm', '549,00 €', '', 'Sur commande', 'Quatre arceaux croisés, résiste au vent et à la neige. Livrée sous 10 jours.'),
  // Sacs à dos
  p('Sac à dos Randonnée 22 L', 'VM-SA-22', 'Sac à dos', 'Vertimont', 'Randonnée', 'Taille unique', '720 g', '22 L', '', '', '59,00 €', '', 'En stock', 'Pour la journée : dos ventilé, ceinture, housse de pluie intégrée.'),
  p('Sac à dos Randonnée 35 L', 'VM-SA-35', 'Sac à dos', 'Vertimont', 'Randonnée', 'M, L', '1,1 kg', '35 L', '', '', '89,00 €', '', 'En stock', 'Week-end en refuge : dos réglable, accès frontal, poche à eau compatible.'),
  p('Sac à dos Trek 50 L femme', 'VM-SA-50F', 'Sac à dos', 'Névé', 'Trek', 'S, M', '1,6 kg', '50 L', '', '', '179,00 €', '', 'En stock', 'Dos et ceinture adaptés à la morphologie féminine, pour 3 à 5 jours en autonomie.'),
  p('Sac à dos Trek 60 L', 'VM-SA-60', 'Sac à dos', 'Névé', 'Trek', 'M, L', '1,8 kg', '60 L', '', '', '189,00 €', '219,00 €', 'Stock limité', 'Pour plusieurs jours avec tente : portage réglable jusqu’à 20 kg, accès par le bas.'),
  p('Sac de trail 12 L', 'VM-SA-TR12', 'Sac à dos', 'Krestel', 'Trail', 'S, M, L', '280 g', '12 L', '', '', '99,00 €', '', 'En stock', 'Gilet de course avec deux flasques souples de 500 ml fournies.'),
  // Sacs de couchage et matelas
  p('Sac de couchage Été 15', 'VM-CO-15', 'Sac de couchage', 'Vertimont', 'Camping', '180 cm, 200 cm', '850 g', '', 'Confort 15 °C, limite 10 °C', '', '49,00 €', '', 'En stock', 'Synthétique, forme rectangulaire, s’ouvre en couverture. Pour l’été en camping.'),
  p('Sac de couchage Trek 5', 'VM-CO-05', 'Sac de couchage', 'Névé', 'Trek', '180 cm, 200 cm', '1,1 kg', '', 'Confort 5 °C, limite 0 °C', '', '149,00 €', '', 'En stock', 'Duvet 80/20, forme sarcophage, se compresse à la taille d’un melon. Trois saisons en montagne.'),
  p('Sac de couchage Hiver -5', 'VM-CO-M5', 'Sac de couchage', 'Névé', 'Alpinisme', '200 cm', '1,5 kg', '', 'Confort -5 °C, limite -11 °C', '', '299,00 €', '349,00 €', 'Stock limité', 'Duvet 90/10, capuche ajustable, collerette. Pour le bivouac d’hiver.'),
  p('Matelas autogonflant 3,8 cm', 'VM-CO-MAT', 'Matelas', 'Vertimont', 'Camping', '183 x 51 cm', '980 g', '', 'Isolation R 3,5', '', '69,00 €', '', 'En stock', 'Se gonfle tout seul en ouvrant la valve, confortable et isolant trois saisons.'),
  p('Matelas gonflable Ultralight', 'VM-CO-ULM', 'Matelas', 'Névé', 'Trek', '183 x 51 cm', '430 g', '', 'Isolation R 4,2', '', '149,00 €', '', 'En stock', 'Épais de 7 cm, se plie à la taille d’une gourde, sac de gonflage fourni.'),
  // Chaussures
  p('Chaussures de randonnée Sentier Mid homme', 'VM-CH-SMH', 'Chaussures de randonnée', 'Vertimont', 'Randonnée', '40, 41, 42, 43, 44, 45, 46', '1,2 kg la paire', '', '', 'Membrane imperméable', '119,00 €', '', 'En stock', 'Tige montante, semelle crantée, membrane imperméable. Taillent normalement.'),
  p('Chaussures de randonnée Sentier Mid femme', 'VM-CH-SMF', 'Chaussures de randonnée', 'Vertimont', 'Randonnée', '36, 37, 38, 39, 40, 41, 42', '1,0 kg la paire', '', '', 'Membrane imperméable', '119,00 €', '', 'En stock', 'Version femme de la Sentier Mid, forme plus étroite au talon.'),
  p('Chaussures basses Rando Light', 'VM-CH-RLB', 'Chaussures de randonnée', 'Krestel', 'Randonnée', '37, 38, 39, 40, 41, 42, 43, 44, 45', '780 g la paire', '', '', 'Non imperméable', '89,00 €', '109,00 €', 'En stock', 'Légères et respirantes pour les chemins secs et l’été.'),
  p('Chaussures de trek Altitude cuir', 'VM-CH-ALT', 'Chaussures de randonnée', 'Névé', 'Trek', '39, 40, 41, 42, 43, 44, 45, 46', '1,5 kg la paire', '', '', 'Cuir et membrane imperméable', '229,00 €', '', 'Stock limité', 'Tige haute en cuir, semelle rigide pour porter un sac lourd. Taillent petit : prendre une demi-pointure au-dessus.'),
  p('Chaussures de trail Krestel Speed', 'VM-CH-TRA', 'Chaussures de trail', 'Krestel', 'Trail', '38, 39, 40, 41, 42, 43, 44, 45', '560 g la paire', '', '', 'Non imperméable', '129,00 €', '', 'En stock', 'Drop de 6 mm, crampons de 5 mm, pour les sentiers techniques.'),
  p('Chaussures de trail Krestel Ultra', 'VM-CH-TRU', 'Chaussures de trail', 'Krestel', 'Trail', '38, 39, 40, 41, 42, 43, 44, 45', '600 g la paire', '', '', 'Non imperméable', '159,00 €', '', 'Rupture', 'Très amortie pour les longues distances. Retour prévu sous 3 semaines.'),
  // Vestes et vêtements
  p('Veste imperméable Orage homme', 'VM-VE-ORH', 'Veste', 'Vertimont', 'Randonnée', 'S, M, L, XL, XXL', '390 g', '', '', '20 000 mm', '159,00 €', '', 'En stock', 'Membrane 3 couches respirante, capuche réglable compatible casque, aérations sous les bras.'),
  p('Veste imperméable Orage femme', 'VM-VE-ORF', 'Veste', 'Vertimont', 'Randonnée', 'XS, S, M, L, XL', '350 g', '', '', '20 000 mm', '159,00 €', '', 'En stock', 'Version femme de la veste Orage.'),
  p('Veste de pluie Compacte', 'VM-VE-CMP', 'Veste', 'Krestel', 'Trail', 'XS, S, M, L, XL', '190 g', '', '', '10 000 mm', '89,00 €', '', 'En stock', 'Se range dans sa poche, pour le trail et les journées incertaines.'),
  p('Doudoune légère Plume', 'VM-VE-PLU', 'Veste', 'Névé', 'Trek', 'XS, S, M, L, XL', '280 g', '', 'Confort jusqu’à -5 °C en activité', 'Déperlant', '179,00 €', '209,00 €', 'Stock limité', 'Duvet 90/10, se compresse dans un sac de la taille d’une gourde. Couche chaude du soir au bivouac.'),
  p('Polaire Grille', 'VM-VE-POL', 'Polaire', 'Vertimont', 'Randonnée', 'XS, S, M, L, XL, XXL', '320 g', '', '', '', '49,00 €', '', 'En stock', 'Polaire chaude et respirante, demi-zip, se porte sous la veste imperméable.'),
  p('T-shirt technique mérinos', 'VM-VE-TSM', 'Vêtement', 'Névé', 'Trek', 'XS, S, M, L, XL', '150 g', '', '', '', '69,00 €', '', 'En stock', 'Laine mérinos 150 g/m², ne garde pas les odeurs : plusieurs jours sans le laver.'),
  p('Pantalon de randonnée modulable', 'VM-VE-PAN', 'Vêtement', 'Vertimont', 'Randonnée', '36, 38, 40, 42, 44, 46, 48', '380 g', '', '', 'Déperlant', '59,00 €', '', 'En stock', 'Jambes amovibles par zip pour passer en short, tissu extensible.'),
  p('Collant de trail chaud', 'VM-VE-COL', 'Vêtement', 'Krestel', 'Trail', 'XS, S, M, L, XL', '200 g', '', '', '', '55,00 €', '', 'Stock limité', 'Intérieur gratté pour courir l’hiver, poche zippée au dos.'),
  p('Gants polaires tactiles', 'VM-VE-GAN', 'Vêtement', 'Vertimont', 'Randonnée', 'S, M, L, XL', '60 g', '', '', '', '19,00 €', '', 'En stock', 'Bout des doigts compatible avec les écrans tactiles.'),
  // Bâtons, lampes, navigation
  p('Bâtons de marche télescopiques (paire)', 'VM-BA-TEL', 'Bâtons', 'Vertimont', 'Randonnée', '105 à 135 cm', '520 g la paire', '', '', '', '45,00 €', '', 'En stock', 'Aluminium, blocage rapide, rondelles neige fournies.'),
  p('Bâtons pliants carbone (paire)', 'VM-BA-CAR', 'Bâtons', 'Krestel', 'Trail', '115, 125 cm', '290 g la paire', '', '', '', '129,00 €', '', 'Stock limité', 'Se plient en trois en deux secondes, pour le trail et la randonnée rapide.'),
  p('Lampe frontale 400 lumens', 'VM-LA-400', 'Lampe frontale', 'Vertimont', 'Randonnée', '', '85 g', '', '', 'Étanche IPX4', '39,00 €', '', 'En stock', 'Rechargeable par USB, mode rouge pour ne pas éblouir, 8 heures à puissance moyenne.'),
  p('Lampe frontale 1000 lumens', 'VM-LA-1000', 'Lampe frontale', 'Krestel', 'Trail', '', '150 g', '', '', 'Étanche IPX7', '99,00 €', '119,00 €', 'En stock', 'Éclairage réactif qui s’adapte à la luminosité, pour le trail de nuit.'),
  p('Montre GPS de randonnée', 'VM-NA-GPS', 'Navigation', 'Krestel', 'Trail', '', '55 g', '', '', 'Étanche 50 m', '299,00 €', '', 'Stock limité', 'Cartes topographiques, suivi d’itinéraire, 14 jours d’autonomie en mode montre.'),
  p('Boussole de randonnée', 'VM-NA-BOU', 'Navigation', 'Vertimont', 'Randonnée', '', '40 g', '', '', '', '19,00 €', '', 'En stock', 'Plaquette transparente avec loupe et graduations pour cartes au 1:25 000.'),
  // Cuisine et hydratation
  p('Réchaud à gaz compact', 'VM-CU-RECH', 'Cuisine', 'Névé', 'Trek', '', '90 g', '', '', '', '39,00 €', '', 'En stock', 'Se visse sur une cartouche à valve, fait bouillir 1 L d’eau en 4 minutes.'),
  p('Cartouche de gaz 230 g', 'VM-CU-GAZ', 'Cuisine', 'Névé', 'Trek', '', '370 g', '230 g', '', '', '7,90 €', '', 'En stock', 'Mélange butane-propane pour la montagne. Vendue en magasin uniquement, pas d’envoi par colis.'),
  p('Popote titane 750 ml', 'VM-CU-POP', 'Cuisine', 'Névé', 'Trek', '', '105 g', '750 ml', '', '', '45,00 €', '', 'Stock limité', 'Casserole et couvercle en titane, la cartouche de 230 g tient dedans.'),
  p('Gourde isotherme 750 ml', 'VM-CU-GOU', 'Hydratation', 'Vertimont', 'Randonnée', '', '360 g', '750 ml', 'Chaud 12 heures, froid 24 heures', '', '29,00 €', '', 'En stock', 'Inox double paroi, bouchon étanche.'),
  p('Poche à eau 2 L', 'VM-CU-POC', 'Hydratation', 'Vertimont', 'Randonnée', '', '180 g', '2 L', '', '', '29,00 €', '', 'En stock', 'Tuyau avec valve à mordre, large ouverture pour le nettoyage.'),
  p('Filtre à eau de randonnée', 'VM-CU-FIL', 'Hydratation', 'Névé', 'Trek', '', '85 g', '', '', '', '45,00 €', '', 'En stock', 'Filtre les bactéries et parasites des ruisseaux, se visse sur une gourde souple.'),
  // Escalade et accessoires
  p('Baudrier d’escalade', 'VM-ES-BAU', 'Escalade', 'Vertimont', 'Escalade', 'XS, S, M, L', '340 g', '', '', '', '59,00 €', '', 'En stock', 'Quatre porte-matériel, cuissards réglables. Norme EN 12277.'),
  p('Chaussons d’escalade débutant', 'VM-ES-CHA', 'Escalade', 'Krestel', 'Escalade', '36, 37, 38, 39, 40, 41, 42, 43, 44', '420 g la paire', '', '', '', '69,00 €', '', 'En stock', 'Forme plate et confortable pour la salle. Prendre une pointure en dessous de sa taille de ville.'),
  p('Corde d’escalade 9,8 mm 60 m', 'VM-ES-COR', 'Escalade', 'Névé', 'Escalade', '60 m', '3,9 kg', '', '', 'Traitement déperlant', '149,00 €', '169,00 €', 'Stock limité', 'Corde à simple pour la falaise, marquage du milieu.'),
  p('Casque d’escalade', 'VM-ES-CAS', 'Escalade', 'Vertimont', 'Escalade', 'Taille unique (52 à 62 cm)', '310 g', '', '', '', '55,00 €', '', 'En stock', 'Protège des chutes de pierres en falaise et en via ferrata.'),
  p('Kit via ferrata', 'VM-ES-VIA', 'Escalade', 'Vertimont', 'Escalade', '', '480 g', '', '', '', '89,00 €', '', 'En stock', 'Longes avec absorbeur d’énergie et deux mousquetons automatiques. À utiliser avec baudrier et casque.'),
  p('Couverture de survie', 'VM-AC-SUR', 'Accessoire', 'Vertimont', 'Randonnée', '', '60 g', '', '', '', '4,90 €', '', 'En stock', 'Couverture isotherme or et argent, 210 x 160 cm.'),
  p('Trousse de premiers secours randonnée', 'VM-AC-TRO', 'Accessoire', 'Vertimont', 'Randonnée', '', '210 g', '', '', 'Pochette étanche', '24,00 €', '', 'En stock', 'Pansements, compresses, pince à tiques, bande et désinfectant dans une pochette étanche.'),
  p('Location tente Dôme Trek 2 (week-end)', 'VM-LO-TEN', 'Location', 'Vertimont', 'Trek', '', '2,4 kg', '2 places', '', '3 000 mm', '35,00 €', '', 'Sur réservation', 'Location du vendredi soir au lundi matin, caution de 150 €. À réserver en magasin.'),
];

writeCatalogue(new URL('./', import.meta.url), 'vertimont', COLUMNS, ROWS);
