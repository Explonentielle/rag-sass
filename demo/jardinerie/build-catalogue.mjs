// Catalogue inventé de la jardinerie de démonstration « Serres de Florelle » (roadmap V2 P6.40).
// node demo/jardinerie/build-catalogue.mjs → demo/jardinerie/catalogue.csv et catalogue.json
import { writeCatalogue } from '../write-catalogue.mjs';

const COLUMNS = ['Nom', 'Référence', 'Catégorie', 'Nom latin', 'Exposition', 'Arrosage', 'Rusticité', 'Hauteur adulte', 'Contenance', 'Animaux', 'Prix', 'Prix barré', 'Disponibilité'];

const p = (Nom, Référence, Catégorie, latin, Exposition, Arrosage, Rusticité, hauteur, Contenance, Animaux, Prix, barre, Disponibilité, Description) => ({
  Nom, Référence, Catégorie, 'Nom latin': latin, Exposition, Arrosage, Rusticité, 'Hauteur adulte': hauteur, Contenance, Animaux, Prix, 'Prix barré': barre, Disponibilité, Description,
});
const SANS = 'Sans danger pour chats et chiens';
const TOX = 'Toxique pour chats et chiens';
const ART = (Nom, Référence, Catégorie, Contenance, Prix, barre, Disponibilité, Description) => p(Nom, Référence, Catégorie, '', '', '', '', '', Contenance, '', Prix, barre, Disponibilité, Description);

const ROWS = [
  // Plantes d'intérieur
  p('Monstera deliciosa', 'SF-IN-MON', 'Plante d’intérieur', 'Monstera deliciosa', 'Lumière vive sans soleil direct', 'Modéré : quand le terreau est sec sur 3 cm', 'Non rustique (minimum 15 °C)', '200 cm', 'Pot de 21 cm, hauteur 80 cm', TOX, '39,90 €', '', 'En stock', 'Grandes feuilles découpées, pousse vite. Tuteur en mousse conseillé dès 1 m.'),
  p('Sansevière', 'SF-IN-SAN', 'Plante d’intérieur', 'Dracaena trifasciata', 'Lumière vive à mi-ombre', 'Faible : toutes les 3 semaines', 'Non rustique (minimum 12 °C)', '90 cm', 'Pot de 17 cm, hauteur 60 cm', TOX, '19,90 €', '', 'En stock', 'Presque increvable, supporte les oublis d’arrosage et les pièces peu lumineuses.'),
  p('Aspidistra', 'SF-IN-ASP', 'Plante d’intérieur', 'Aspidistra elatior', 'Ombre à mi-ombre', 'Faible : toutes les 2 semaines', 'Non rustique (minimum 5 °C)', '80 cm', 'Pot de 17 cm, hauteur 50 cm', SANS, '24,90 €', '', 'En stock', 'La plante des pièces sombres et des couloirs. Sans danger pour les animaux.'),
  p('Pilea peperomioides', 'SF-IN-PIL', 'Plante d’intérieur', 'Pilea peperomioides', 'Lumière vive sans soleil direct', 'Modéré : chaque semaine', 'Non rustique (minimum 10 °C)', '30 cm', 'Pot de 12 cm', SANS, '12,90 €', '', 'En stock', 'Feuilles rondes comme des pièces, fait des rejets faciles à partager.'),
  p('Ficus lyrata', 'SF-IN-FIC', 'Plante d’intérieur', 'Ficus lyrata', 'Lumière vive, un peu de soleil le matin', 'Modéré : quand le terreau est sec sur 3 cm', 'Non rustique (minimum 15 °C)', '250 cm', 'Pot de 24 cm, hauteur 120 cm', TOX, '79,90 €', '89,90 €', 'Stock limité', 'Grandes feuilles en forme de violon. N’aime pas être déplacé ni les courants d’air.'),
  p('Calathea orbifolia', 'SF-IN-CAL', 'Plante d’intérieur', 'Goeppertia orbifolia', 'Mi-ombre, jamais de soleil direct', 'Régulier : terreau toujours frais, eau non calcaire', 'Non rustique (minimum 16 °C)', '60 cm', 'Pot de 17 cm', SANS, '29,90 €', '', 'Stock limité', 'Feuillage rayé argent. Aime l’humidité : salle de bain lumineuse idéale.'),
  p('Pothos doré', 'SF-IN-POT', 'Plante d’intérieur', 'Epipremnum aureum', 'Mi-ombre à lumière vive', 'Modéré : chaque semaine', 'Non rustique (minimum 12 °C)', 'Retombant, 2 m', 'Pot suspendu de 15 cm', TOX, '16,90 €', '', 'En stock', 'Plante retombante très facile, idéale en suspension ou sur une étagère.'),
  p('Kentia', 'SF-IN-KEN', 'Plante d’intérieur', 'Howea forsteriana', 'Mi-ombre à lumière vive', 'Modéré : chaque semaine en été, tous les 15 jours en hiver', 'Non rustique (minimum 10 °C)', '250 cm', 'Pot de 24 cm, hauteur 140 cm', SANS, '89,00 €', '', 'En stock', 'Palmier d’intérieur élégant et tolérant, sans danger pour les animaux.'),
  p('Zamioculcas', 'SF-IN-ZAM', 'Plante d’intérieur', 'Zamioculcas zamiifolia', 'Ombre à lumière vive', 'Faible : toutes les 3 semaines', 'Non rustique (minimum 12 °C)', '70 cm', 'Pot de 17 cm', TOX, '27,90 €', '', 'Rupture', 'Feuillage brillant, supporte l’ombre et la sécheresse. Retour prévu sous 2 semaines.'),
  p('Orchidée Phalaenopsis blanche', 'SF-IN-ORC', 'Plante d’intérieur', 'Phalaenopsis', 'Lumière vive sans soleil direct', 'Faible : tremper le pot 10 minutes tous les 10 jours', 'Non rustique (minimum 16 °C)', '50 cm', 'Pot transparent de 12 cm, 2 tiges', SANS, '24,90 €', '', 'En stock', 'Floraison de deux à trois mois. Couper la tige au-dessus du deuxième œil après la floraison.'),
  // Extérieur : vivaces et fleurs
  p('Lavande vraie', 'SF-EX-LAV', 'Vivace', 'Lavandula angustifolia', 'Plein soleil', 'Faible une fois installée', 'Rustique (-15 °C)', '50 cm', 'Pot de 2 L', SANS, '6,90 €', '', 'En stock', 'Parfumée, attire les abeilles, supporte la sécheresse et le calcaire. Tailler après la floraison.'),
  p('Géranium vivace Rozanne', 'SF-EX-GER', 'Vivace', 'Geranium Rozanne', 'Soleil à mi-ombre', 'Modéré', 'Rustique (-20 °C)', '50 cm', 'Pot de 2 L', SANS, '9,90 €', '', 'En stock', 'Fleurs bleues de juin aux gelées, couvre-sol sans entretien.'),
  p('Hortensia Annabelle', 'SF-EX-HOR', 'Arbuste', 'Hydrangea arborescens Annabelle', 'Mi-ombre', 'Régulier : terre fraîche', 'Rustique (-25 °C)', '150 cm', 'Pot de 4 L', TOX, '22,90 €', '', 'En stock', 'Grosses boules blanches en été. Fleurit même après une taille sévère en fin d’hiver.'),
  p('Rosier grimpant Pierre de Ronsard', 'SF-EX-ROS', 'Rosier', 'Rosa Pierre de Ronsard', 'Plein soleil', 'Modéré, au pied', 'Rustique (-20 °C)', '300 cm', 'Pot de 5 L', SANS, '29,90 €', '34,90 €', 'Stock limité', 'Grosses fleurs rose tendre, remontant. Pour une arche, un mur ou une pergola.'),
  p('Rosier buisson parfumé', 'SF-EX-ROB', 'Rosier', 'Rosa', 'Plein soleil', 'Modéré, au pied', 'Rustique (-20 °C)', '100 cm', 'Pot de 4 L', SANS, '19,90 €', '', 'En stock', 'Fleurs rouges très parfumées de juin à octobre.'),
  p('Gaura blanc', 'SF-EX-GAU', 'Vivace', 'Gaura lindheimeri', 'Plein soleil', 'Faible', 'Rustique (-15 °C)', '80 cm', 'Pot de 2 L', SANS, '8,90 €', '', 'En stock', 'Fleurs légères comme des papillons de juin à octobre, résiste à la sécheresse.'),
  p('Hellébore de Noël', 'SF-EX-HEL', 'Vivace', 'Helleborus niger', 'Mi-ombre à ombre', 'Modéré', 'Rustique (-25 °C)', '30 cm', 'Pot de 2 L', TOX, '12,90 €', '', 'En stock', 'Fleurit en plein hiver, de décembre à mars. Toxique si ingéré.'),
  p('Graminée Miscanthus', 'SF-EX-MIS', 'Vivace', 'Miscanthus sinensis', 'Plein soleil', 'Modéré', 'Rustique (-20 °C)', '150 cm', 'Pot de 3 L', SANS, '14,90 €', '', 'Stock limité', 'Feuillage graphique et plumets argentés en automne. Couper au ras en mars.'),
  // Arbustes et haies
  p('Photinia Red Robin', 'SF-AR-PHO', 'Arbuste', 'Photinia fraseri Red Robin', 'Soleil à mi-ombre', 'Modéré la première année', 'Rustique (-15 °C)', '300 cm', 'Pot de 4 L, hauteur 60 cm', SANS, '16,90 €', '', 'En stock', 'Persistant aux jeunes pousses rouges, pour une haie. Planter tous les 80 cm.'),
  p('Laurier-tin', 'SF-AR-LAU', 'Arbuste', 'Viburnum tinus', 'Soleil à ombre', 'Faible une fois installé', 'Rustique (-15 °C)', '250 cm', 'Pot de 4 L, hauteur 50 cm', TOX, '17,90 €', '', 'En stock', 'Persistant à fleurs blanches en hiver, pour une haie libre. Planter tous les 80 cm.'),
  p('Charme commun (lot de 10)', 'SF-AR-CHA', 'Arbuste', 'Carpinus betulus', 'Soleil à mi-ombre', 'Modéré la première année', 'Rustique (-30 °C)', '400 cm', '10 plants racines nues, 60 à 80 cm', SANS, '29,90 €', '', 'Sur commande', 'Haie champêtre qui garde ses feuilles sèches en hiver. Racines nues de novembre à mars, 3 plants par mètre.'),
  p('Olivier', 'SF-AR-OLI', 'Arbuste', 'Olea europaea', 'Plein soleil', 'Faible ; régulier en pot l’été', 'Rustique jusqu’à -10 °C', '400 cm', 'Pot de 15 L, hauteur 120 cm', SANS, '89,00 €', '99,00 €', 'En stock', 'Persistant méditerranéen, en pleine terre au sud ou en grand pot ailleurs. Rentrer le pot ou le protéger sous -5 °C.'),
  p('Érable du Japon', 'SF-AR-ERA', 'Arbuste', 'Acer palmatum', 'Mi-ombre', 'Régulier : terre fraîche', 'Rustique (-20 °C)', '300 cm', 'Pot de 10 L, hauteur 80 cm', SANS, '59,00 €', '', 'Stock limité', 'Feuillage pourpre découpé, rouge vif en automne. Terre acide, à l’abri du vent.'),
  p('Buddleia', 'SF-AR-BUD', 'Arbuste', 'Buddleja davidii', 'Plein soleil', 'Faible', 'Rustique (-15 °C)', '250 cm', 'Pot de 4 L', SANS, '14,90 €', '', 'En stock', 'L’arbre aux papillons, fleurs violettes parfumées tout l’été. Tailler court en mars.'),
  // Fruitiers
  p('Pommier Reine des reinettes', 'SF-FR-POM', 'Fruitier', 'Malus domestica', 'Plein soleil', 'Régulier la première année', 'Rustique (-25 °C)', '400 cm', 'Pot de 10 L, demi-tige', SANS, '39,90 €', '', 'En stock', 'Pomme croquante et acidulée, récolte en septembre. Autofertile partiellement : un deuxième pommier à moins de 50 m double la récolte.'),
  p('Figuier Brown Turkey', 'SF-FR-FIG', 'Fruitier', 'Ficus carica', 'Plein soleil', 'Faible une fois installé', 'Rustique (-12 °C)', '400 cm', 'Pot de 10 L', TOX, '34,90 €', '', 'En stock', 'Deux récoltes par an au sud, une au nord. Autofertile.'),
  p('Framboisier remontant (lot de 3)', 'SF-FR-FRA', 'Fruitier', 'Rubus idaeus', 'Soleil à mi-ombre', 'Régulier', 'Rustique (-25 °C)', '150 cm', '3 pots de 1 L', SANS, '19,90 €', '', 'En stock', 'Récolte en juin puis de septembre aux gelées. Planter à 50 cm d’écart.'),
  p('Myrtillier', 'SF-FR-MYR', 'Fruitier', 'Vaccinium corymbosum', 'Soleil à mi-ombre', 'Régulier, eau non calcaire', 'Rustique (-25 °C)', '150 cm', 'Pot de 3 L', SANS, '16,90 €', '', 'Stock limité', 'Exige une terre de bruyère acide. Deux variétés améliorent la récolte.'),
  p('Citronnier 4 saisons', 'SF-FR-CIT', 'Fruitier', 'Citrus limon', 'Plein soleil', 'Régulier en été, réduit en hiver', 'Non rustique (rentrer sous 0 °C)', '200 cm en pot', 'Pot de 7 L, hauteur 80 cm', TOX, '49,90 €', '', 'En stock', 'Fleurit et donne des citrons toute l’année. Hiverner dans une pièce lumineuse hors gel.'),
  // Potager et aromatiques
  p('Basilic grand vert', 'SF-PO-BAS', 'Aromatique', 'Ocimum basilicum', 'Plein soleil', 'Régulier', 'Annuelle (craint le froid sous 10 °C)', '40 cm', 'Pot de 10,5 cm', SANS, '3,50 €', '', 'En stock', 'À planter après les saints de glace (mi-mai), pincer les fleurs pour garder les feuilles.'),
  p('Thym', 'SF-PO-THY', 'Aromatique', 'Thymus vulgaris', 'Plein soleil', 'Faible', 'Rustique (-15 °C)', '30 cm', 'Pot de 10,5 cm', SANS, '3,90 €', '', 'En stock', 'Persistant, se récolte toute l’année. Terre pauvre et drainée.'),
  p('Menthe verte', 'SF-PO-MEN', 'Aromatique', 'Mentha spicata', 'Mi-ombre', 'Régulier', 'Rustique (-20 °C)', '50 cm', 'Pot de 10,5 cm', TOX, '3,50 €', '', 'En stock', 'Très envahissante : la cultiver en pot. Toxique pour les chats en grande quantité.'),
  p('Plants de tomates Cœur de bœuf (lot de 6)', 'SF-PO-TOM', 'Potager', 'Solanum lycopersicum', 'Plein soleil', 'Régulier, au pied', 'Annuelle (craint le gel)', '180 cm', '6 godets', SANS, '9,90 €', '', 'Sur commande', 'Disponibles d’avril à juin, à planter après les saints de glace avec un tuteur.'),
  p('Graines de radis 18 jours', 'SF-PO-RAD', 'Semences', 'Raphanus sativus', 'Soleil à mi-ombre', 'Régulier', 'Rustique', '', 'Sachet de 10 g (environ 1 000 graines)', SANS, '2,50 €', '', 'En stock', 'Semis de mars à septembre, récolte trois semaines plus tard. Idéal pour les enfants.'),
  p('Graines de prairie fleurie mellifère', 'SF-PO-PRA', 'Semences', 'Mélange', 'Plein soleil', 'Faible', 'Rustique', '60 cm', 'Boîte de 250 g pour 25 m²', SANS, '14,90 €', '', 'En stock', 'Mélange de fleurs annuelles et vivaces pour les pollinisateurs. Semis d’avril à juin.'),
  // Terreaux et engrais
  ART('Terreau universel Florelle 50 L', 'SF-TE-UNI', 'Terreau et engrais', 'Sac de 50 L', '12,90 €', '', 'En stock', 'Utilisable en agriculture biologique, pour plantations, pots et jardinières.'),
  ART('Terreau plantes d’intérieur Florelle 20 L', 'SF-TE-INT', 'Terreau et engrais', 'Sac de 20 L', '8,90 €', '', 'En stock', 'Léger et drainant, avec engrais pour trois mois.'),
  ART('Terre de bruyère Florelle 40 L', 'SF-TE-BRU', 'Terreau et engrais', 'Sac de 40 L', '13,90 €', '', 'En stock', 'Terre acide pour hortensias bleus, érables du Japon, myrtilliers et rhododendrons.'),
  ART('Engrais liquide plantes vertes 1 L', 'SF-TE-ENG', 'Terreau et engrais', 'Flacon de 1 L', '7,90 €', '', 'En stock', 'Un bouchon dans 1 L d’eau tous les 15 jours au printemps et en été.'),
  ART('Billes d’argile 10 L', 'SF-TE-BIL', 'Terreau et engrais', 'Sac de 10 L', '6,90 €', '', 'En stock', 'Couche drainante au fond des pots, évite la pourriture des racines.'),
  // Pots
  ART('Pot en terre cuite 30 cm', 'SF-PT-TC30', 'Pot', 'Diamètre 30 cm, 12 L', '19,90 €', '', 'En stock', 'Terre cuite d’Italie, résiste au gel, trou de drainage.'),
  ART('Cache-pot en céramique 21 cm', 'SF-PT-CER', 'Pot', 'Diamètre 21 cm', '24,90 €', '29,90 €', 'En stock', 'Céramique émaillée vert sauge, sans trou : pour un pot de 17 à 19 cm.'),
  ART('Jardinière balcon 80 cm avec réserve d’eau', 'SF-PT-JAR', 'Pot', 'Longueur 80 cm, 25 L', '29,90 €', '', 'Stock limité', 'Réserve d’eau de 5 L, crochets de balcon fournis.'),
  ART('Bac à potager surélevé en bois', 'SF-PT-BAC', 'Pot', '120 x 60 x 80 cm', '149,00 €', '', 'Sur commande', 'Pin traité classe 4, bâche fournie, se cultive sans se baisser. Livré sous 10 jours.'),
  // Outils
  ART('Sécateur à lames franches', 'SF-OU-SEC', 'Outil', 'Coupe jusqu’à 22 mm', '29,90 €', '', 'En stock', 'Lames en acier forgé, pour les rosiers et arbustes.'),
  ART('Arrosoir 10 L', 'SF-OU-ARR', 'Outil', '10 L', '14,90 €', '', 'En stock', 'Pomme d’arrosage amovible pour les semis.'),
  ART('Tuyau d’arrosage 25 m avec dévidoir', 'SF-OU-TUY', 'Outil', '25 m, diamètre 15 mm', '59,90 €', '69,90 €', 'Stock limité', 'Dévidoir mural, pistolet huit jets et raccords fournis.'),
  ART('Gants de jardinage', 'SF-OU-GAN', 'Outil', 'Tailles 7 à 10', '9,90 €', '', 'En stock', 'Paume enduite, dos aéré, protègent des épines.'),
  ART('Bêche à bord franc', 'SF-OU-BEC', 'Outil', 'Manche 90 cm', '34,90 €', '', 'En stock', 'Lame en acier trempé, manche en frêne.'),
  ART('Kit de plantation intérieur', 'SF-OU-KIT', 'Outil', '3 outils', '12,90 €', '', 'En stock', 'Mini-pelle, râteau et pulvérisateur pour rempoter les plantes d’intérieur.'),
];

writeCatalogue(new URL('./', import.meta.url), 'serres-de-florelle', COLUMNS, ROWS);
