// Catalogue inventé de la boutique de démonstration « Cycles Marlo » (roadmap V2 P6.40).
// node demo/cycles/build-catalogue.mjs → demo/cycles/catalogue.csv et catalogue.json
import { writeCatalogue } from '../write-catalogue.mjs';

const COLUMNS = ['Nom', 'Référence', 'Catégorie', 'Marque', 'Usage', 'Taille', 'Taille du cycliste', 'Poids', 'Vitesses', 'Autonomie', 'Prix', 'Prix barré', 'Disponibilité'];

const p = (Nom, Référence, Catégorie, Marque, Usage, Taille, cycliste, Poids, Vitesses, Autonomie, Prix, barre, Disponibilité, Description) => ({
  Nom, Référence, Catégorie, Marque, Usage, Taille, 'Taille du cycliste': cycliste, Poids, Vitesses, Autonomie, Prix, 'Prix barré': barre, Disponibilité, Description,
});

const ROWS = [
  // Vélos de ville
  p('Vélo de ville Marlo City 3, taille S', 'CM-VI-03S', 'Vélo de ville', 'Marlo', 'Ville', 'S', '1,55 à 1,68 m', '15,2 kg', '3', '', '549,00 €', '', 'En stock', 'Cadre bas en aluminium, moyeu à 3 vitesses sans entretien, garde-boue, porte-bagages et éclairage dynamo.'),
  p('Vélo de ville Marlo City 3, taille M', 'CM-VI-03M', 'Vélo de ville', 'Marlo', 'Ville', 'M', '1,68 à 1,80 m', '15,6 kg', '3', '', '549,00 €', '', 'En stock', 'Le City 3 en taille M : cadre bas, 3 vitesses dans le moyeu, équipé pour la ville.'),
  p('Vélo de ville Marlo City 7, taille S', 'CM-VI-07S', 'Vélo de ville', 'Marlo', 'Ville', 'S', '1,55 à 1,68 m', '16,1 kg', '7', '', '689,00 €', '', 'En stock', 'Sept vitesses dans le moyeu pour les côtes, freins à disque hydrauliques, béquille centrale.'),
  p('Vélo de ville Marlo City 7, taille L', 'CM-VI-07L', 'Vélo de ville', 'Marlo', 'Ville', 'L', '1,80 à 1,95 m', '16,8 kg', '7', '', '689,00 €', '', 'Sur commande', 'Le City 7 en grande taille. Livré en boutique sous 10 jours.'),
  p('Vélo hollandais Velora Classic', 'CM-VI-HOL', 'Vélo de ville', 'Velora', 'Ville', 'M', '1,65 à 1,82 m', '19,5 kg', '1', '', '479,00 €', '529,00 €', 'Stock limité', 'Position droite, frein à rétropédalage, carter de chaîne intégral. Lourd mais increvable.'),
  p('Vélo pliant Velora Fold 6', 'CM-VI-PLI', 'Vélo de ville', 'Velora', 'Ville', 'Taille unique', '1,50 à 1,90 m', '12,4 kg', '6', '', '749,00 €', '', 'En stock', 'Se plie en 20 secondes (60 x 58 x 28 cm), roues de 16 pouces. Accepté dans les trains en bagage.'),
  // Vélos électriques
  p('Vélo électrique Marlo E-City, taille S', 'CM-AE-CS', 'Vélo électrique', 'Marlo', 'Ville', 'S', '1,55 à 1,70 m', '24,0 kg', '7', '70 km', '1 690,00 €', '', 'En stock', 'Moteur arrière 250 W, batterie 418 Wh intégrée au cadre, cadre bas, éclairage sur batterie.'),
  p('Vélo électrique Marlo E-City, taille M', 'CM-AE-CM', 'Vélo électrique', 'Marlo', 'Ville', 'M', '1,70 à 1,85 m', '24,4 kg', '7', '70 km', '1 690,00 €', '', 'En stock', 'Le E-City en taille M : moteur arrière, 70 km d’autonomie en mode normal.'),
  p('Vélo électrique Marlo E-Trek, taille M', 'CM-AE-TM', 'Vélo électrique', 'Marlo', 'Chemins', 'M', '1,68 à 1,82 m', '25,8 kg', '10', '110 km', '2 390,00 €', '2 590,00 €', 'En stock', 'Moteur central 250 W de 75 Nm, batterie 625 Wh, fourche suspendue. Pour les longues sorties et les côtes.'),
  p('Vélo électrique Marlo E-Trek, taille L', 'CM-AE-TL', 'Vélo électrique', 'Marlo', 'Chemins', 'L', '1,80 à 1,95 m', '26,3 kg', '10', '110 km', '2 390,00 €', '', 'Stock limité', 'Le E-Trek en taille L, moteur central et grande batterie.'),
  p('Vélo cargo électrique Velora Family', 'CM-AE-CAR', 'Vélo électrique', 'Velora', 'Ville', 'Taille unique', '1,60 à 1,95 m', '38,0 kg', '9', '80 km', '3 990,00 €', '', 'Sur commande', 'Biporteur avec caisse pour deux enfants (ceintures et banquette), jusqu’à 80 kg de charge. Livré sous 3 semaines.'),
  p('Vélo électrique pliant Velora E-Fold', 'CM-AE-PLI', 'Vélo électrique', 'Velora', 'Ville', 'Taille unique', '1,50 à 1,90 m', '18,5 kg', '7', '50 km', '1 490,00 €', '', 'Rupture', 'Version électrique du Fold, batterie amovible dans la tige de selle. Retour prévu en mars.'),
  // VTT
  p('VTT Kerval Trail 27,5 taille S', 'CM-VT-27S', 'VTT', 'Kerval', 'Montagne', 'S', '1,55 à 1,68 m', '14,1 kg', '10', '', '799,00 €', '', 'En stock', 'Semi-rigide, fourche de 120 mm, roues de 27,5 pouces, freins à disque hydrauliques.'),
  p('VTT Kerval Trail 29 taille M', 'CM-VT-29M', 'VTT', 'Kerval', 'Montagne', 'M', '1,68 à 1,80 m', '14,6 kg', '12', '', '949,00 €', '', 'En stock', 'Semi-rigide, roues de 29 pouces qui passent les obstacles, fourche de 120 mm.'),
  p('VTT Kerval Trail 29 taille L', 'CM-VT-29L', 'VTT', 'Kerval', 'Montagne', 'L', '1,80 à 1,92 m', '14,9 kg', '12', '', '949,00 €', '', 'Stock limité', 'Le Trail 29 en taille L.'),
  p('VTT tout-suspendu Kerval Enduro', 'CM-VT-END', 'VTT', 'Kerval', 'Montagne', 'M', '1,70 à 1,83 m', '15,8 kg', '12', '', '2 290,00 €', '2 590,00 €', 'En stock', 'Débattement de 150 mm à l’avant et à l’arrière, tige de selle télescopique. Pour les descentes engagées.'),
  p('VTT électrique Kerval E-Trail M', 'CM-VT-EM', 'VTT', 'Kerval', 'Montagne', 'M', '1,68 à 1,82 m', '23,9 kg', '12', '90 km', '3 290,00 €', '', 'En stock', 'Semi-rigide électrique, moteur central de 85 Nm, batterie 630 Wh.'),
  // Route et gravel
  p('Vélo de route Strada Corsa 105, taille 52', 'CM-RO-52', 'Vélo de route', 'Strada', 'Route', '52', '1,65 à 1,74 m', '8,9 kg', '22', '', '1 590,00 €', '', 'En stock', 'Cadre carbone, transmission 2 x 11 vitesses, freins à disque. Géométrie endurance, confortable sur la durée.'),
  p('Vélo de route Strada Corsa 105, taille 56', 'CM-RO-56', 'Vélo de route', 'Strada', 'Route', '56', '1,75 à 1,84 m', '9,1 kg', '22', '', '1 590,00 €', '', 'Stock limité', 'Le Corsa en taille 56.'),
  p('Vélo de route aluminium Strada Uno, taille 54', 'CM-RO-U54', 'Vélo de route', 'Strada', 'Route', '54', '1,70 à 1,79 m', '9,8 kg', '16', '', '849,00 €', '949,00 €', 'En stock', 'Premier vélo de route : cadre aluminium, fourche carbone, freins à patins.'),
  p('Gravel Strada Sterrato, taille M', 'CM-GR-M', 'Gravel', 'Strada', 'Chemins', 'M', '1,70 à 1,80 m', '10,2 kg', '11', '', '1 290,00 €', '', 'En stock', 'Monoplateau 11 vitesses, pneus de 40 mm, œillets pour sacoches. Route le matin, chemins l’après-midi.'),
  p('Gravel Strada Sterrato, taille L', 'CM-GR-L', 'Gravel', 'Strada', 'Chemins', 'L', '1,80 à 1,90 m', '10,5 kg', '11', '', '1 290,00 €', '', 'Rupture', 'Le Sterrato en taille L. Retour prévu sous 4 semaines.'),
  // Enfants
  p('Draisienne Marlo Mini', 'CM-EN-DRA', 'Vélo enfant', 'Marlo', 'Enfant', '12 pouces', '2 à 4 ans', '3,4 kg', '', '', '99,00 €', '', 'En stock', 'Vélo sans pédales pour apprendre l’équilibre, selle réglable de 30 à 40 cm.'),
  p('Vélo enfant Marlo Junior 16', 'CM-EN-16', 'Vélo enfant', 'Marlo', 'Enfant', '16 pouces', '4 à 6 ans (1,05 à 1,20 m)', '7,9 kg', '1', '', '219,00 €', '', 'En stock', 'Roues stabilisatrices amovibles, frein à rétropédalage et frein à main.'),
  p('Vélo enfant Marlo Junior 20', 'CM-EN-20', 'Vélo enfant', 'Marlo', 'Enfant', '20 pouces', '6 à 9 ans (1,20 à 1,35 m)', '9,6 kg', '6', '', '289,00 €', '', 'En stock', 'Six vitesses, garde-boue, cadre aluminium léger.'),
  p('VTT enfant Kerval Junior 24', 'CM-EN-24', 'Vélo enfant', 'Kerval', 'Enfant', '24 pouces', '8 à 12 ans (1,35 à 1,50 m)', '11,8 kg', '8', '', '379,00 €', '419,00 €', 'Stock limité', 'Petit VTT avec fourche suspendue et freins à disque mécaniques.'),
  // Casques
  p('Casque urbain Velora Commute', 'CM-CA-URB', 'Casque', 'Velora', 'Ville', 'M (54 à 58 cm)', '', '360 g', '', '', '59,00 €', '', 'En stock', 'Casque avec feu arrière LED intégré et visière, norme EN 1078.'),
  p('Casque urbain Velora Commute L', 'CM-CA-URBL', 'Casque', 'Velora', 'Ville', 'L (58 à 62 cm)', '', '390 g', '', '', '59,00 €', '', 'En stock', 'Le Commute en taille L.'),
  p('Casque route Strada Aero', 'CM-CA-ROU', 'Casque', 'Strada', 'Route', 'M (55 à 59 cm)', '', '250 g', '', '', '119,00 €', '', 'En stock', 'Casque léger et ventilé avec protection contre les chocs en rotation.'),
  p('Casque VTT Kerval Ridge', 'CM-CA-VTT', 'Casque', 'Kerval', 'Montagne', 'M (54 à 58 cm)', '', '340 g', '', '', '89,00 €', '', 'Stock limité', 'Couvre bien la nuque, visière réglable, norme EN 1078.'),
  p('Casque enfant Marlo Kids', 'CM-CA-ENF', 'Casque', 'Marlo', 'Enfant', 'S (48 à 54 cm)', '', '260 g', '', '', '35,00 €', '', 'En stock', 'Casque obligatoire jusqu’à 12 ans, molette de réglage, décor réfléchissant.'),
  // Antivols et éclairage
  p('Antivol en U Fortis 18 mm', 'CM-AN-U18', 'Antivol', 'Fortis', 'Ville', '', '', '1,4 kg', '', '', '69,00 €', '', 'En stock', 'U en acier cémenté de 18 mm, niveau de sécurité élevé, support de cadre fourni.'),
  p('Antivol pliant Fortis Fold', 'CM-AN-PLI', 'Antivol', 'Fortis', 'Ville', '', '', '1,1 kg', '', '', '79,00 €', '', 'En stock', 'Six lames articulées, 85 cm une fois déplié, se range dans son étui sur le cadre.'),
  p('Chaîne antivol Fortis 110 cm', 'CM-AN-CHA', 'Antivol', 'Fortis', 'Ville', '', '', '2,3 kg', '', '', '59,00 €', '69,00 €', 'Stock limité', 'Chaîne de 9 mm gainée et cadenas, pour attacher le cadre et une roue à un arceau.'),
  p('Éclairage avant et arrière Lumio USB', 'CM-EC-KIT', 'Éclairage', 'Lumio', 'Ville', '', '', '120 g', '', '5 heures', '39,00 €', '', 'En stock', 'Kit de deux feux rechargeables par USB, 400 lumens à l’avant, fixation sans outil.'),
  p('Phare avant Lumio 1000', 'CM-EC-1000', 'Éclairage', 'Lumio', 'Chemins', '', '', '180 g', '', '2 heures à pleine puissance', '69,00 €', '', 'En stock', '1 000 lumens pour rouler de nuit sur les chemins, batterie de 4 000 mAh.'),
  // Bagagerie
  p('Sacoche de porte-bagages Velora 20 L', 'CM-SA-20', 'Sacoche', 'Velora', 'Ville', '20 L', '', '850 g', '', '', '65,00 €', '', 'En stock', 'Sacoche étanche à fixation rapide, bandoulière pour la porter à l’épaule.'),
  p('Paire de sacoches Velora Voyage 2 x 25 L', 'CM-SA-50', 'Sacoche', 'Velora', 'Chemins', '2 x 25 L', '', '1,9 kg', '', '', '139,00 €', '', 'Stock limité', 'Deux sacoches étanches pour le voyage à vélo, bandes réfléchissantes.'),
  p('Panier avant en osier Velora', 'CM-SA-PAN', 'Sacoche', 'Velora', 'Ville', '15 L', '', '900 g', '', '', '45,00 €', '', 'En stock', 'Panier tressé à fixer sur le cintre, poignée de transport.'),
  p('Siège enfant arrière Marlo Kid', 'CM-SA-SIE', 'Sacoche', 'Marlo', 'Ville', '', '9 mois à 22 kg', '4,2 kg', '', '', '119,00 €', '', 'En stock', 'Siège sur porte-bagages, harnais trois points, repose-pieds réglables. Porte-bagages renforcé conseillé.'),
  // Pièces et entretien
  p('Chambre à air 700 x 35-43C', 'CM-PI-CH700', 'Pièce', 'Marlo', 'Ville', '700 x 35-43C', '', '160 g', '', '', '8,90 €', '', 'En stock', 'Valve Presta 48 mm, pour la plupart des vélos de ville et gravel.'),
  p('Pneu anti-crevaison Marlo Shield 700 x 40C', 'CM-PI-PN40', 'Pièce', 'Marlo', 'Ville', '700 x 40C', '', '720 g', '', '', '34,90 €', '', 'En stock', 'Bande de protection de 5 mm, flancs réfléchissants. Le pneu le plus vendu en atelier.'),
  p('Pneu VTT Kerval Grip 29 x 2,25', 'CM-PI-PN29', 'Pièce', 'Kerval', 'Montagne', '29 x 2,25', '', '780 g', '', '', '39,90 €', '', 'Stock limité', 'Crampons agressifs pour terrains secs et humides, compatible sans chambre.'),
  p('Chaîne 11 vitesses Strada', 'CM-PI-CHA11', 'Pièce', 'Strada', 'Route', '116 maillons', '', '250 g', '11', '', '29,90 €', '', 'En stock', 'Chaîne pour transmissions 11 vitesses route et gravel, attache rapide fournie.'),
  p('Plaquettes de frein à disque résine', 'CM-PI-PLA', 'Pièce', 'Kerval', 'Montagne', '', '', '40 g', '', '', '14,90 €', '', 'En stock', 'Paire de plaquettes silencieuses, compatibles avec les freins Kerval et Strada.'),
  p('Batterie de rechange Marlo 418 Wh', 'CM-PI-BAT418', 'Pièce', 'Marlo', 'Ville', '418 Wh', '', '2,6 kg', '', '70 km', '549,00 €', '', 'Sur commande', 'Batterie d’origine pour le E-City. Livrée en boutique sous 10 jours.'),
  p('Pompe à pied Lumio Floor', 'CM-PI-POM', 'Pièce', 'Lumio', 'Ville', '', '', '1,5 kg', '', '', '34,90 €', '', 'En stock', 'Manomètre, embout double Presta et Schrader, jusqu’à 11 bars.'),
  p('Kit de réparation crevaison', 'CM-PI-KIT', 'Pièce', 'Marlo', 'Ville', '', '', '60 g', '', '', '6,90 €', '', 'En stock', 'Rustines, colle, démonte-pneus et papier de verre dans une boîte de poche.'),
  // Atelier
  p('Révision complète en atelier', 'CM-AT-REV', 'Atelier', 'Cycles Marlo', 'Tous', '', '', '', '', '', '79,00 €', '', 'Sur rendez-vous', 'Réglage des freins et des vitesses, contrôle des roues, nettoyage et graissage de la transmission. Pièces en plus.'),
  p('Révision vélo électrique en atelier', 'CM-AT-REVE', 'Atelier', 'Cycles Marlo', 'Tous', '', '', '', '', '', '99,00 €', '', 'Sur rendez-vous', 'La révision complète, plus le diagnostic du moteur et de la batterie et la mise à jour du logiciel.'),
];

writeCatalogue(new URL('./', import.meta.url), 'cycles-marlo', COLUMNS, ROWS);
