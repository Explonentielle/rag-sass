// Catalogue inventé de la boutique de démonstration « Maison Linnéa » (roadmap V2 P6.40).
// node demo/mode/build-catalogue.mjs → demo/mode/catalogue.csv et catalogue.json
import { writeCatalogue } from '../write-catalogue.mjs';

const COLUMNS = ['Nom', 'Référence', 'Catégorie', 'Marque', 'Genre', 'Tailles disponibles', 'Couleur', 'Matière', 'Entretien', 'Prix', 'Prix barré', 'Disponibilité'];

const p = (Nom, Référence, Catégorie, Marque, Genre, tailles, Couleur, Matière, Entretien, Prix, barre, Disponibilité, Description) => ({
  Nom, Référence, Catégorie, Marque, Genre, 'Tailles disponibles': tailles, Couleur, Matière, Entretien, Prix, 'Prix barré': barre, Disponibilité, Description,
});
const XS_XL = 'XS, S, M, L, XL';
const S_XXL = 'S, M, L, XL, XXL';

const ROWS = [
  // Robes
  p('Robe portefeuille Linnéa', 'ML-RO-01', 'Robe', 'Linnéa', 'Femme', XS_XL, 'Bleu nuit', '100 % viscose', 'Lavage 30 °C, pas de sèche-linge', '79,00 €', '', 'En stock', 'Robe mi-longue croisée, manches trois-quarts, se noue à la taille. Tombé fluide, convient du bureau au dîner.'),
  p('Robe chemise en lin Linnéa', 'ML-RO-02', 'Robe', 'Linnéa', 'Femme', 'XS, S, M, L', 'Écru', '100 % lin', 'Lavage 30 °C, repassage à la vapeur', '89,00 €', '109,00 €', 'En stock', 'Robe chemise ample avec ceinture amovible, deux poches plaquées. Fraîche en été.'),
  p('Robe pull côtelée Brume', 'ML-RO-03', 'Robe', 'Brume', 'Femme', 'S, M, L', 'Gris chiné', '70 % laine mérinos, 30 % polyamide', 'Lavage main à froid, séchage à plat', '95,00 €', '', 'Stock limité', 'Robe maille côtelée, col montant, longueur genou. Chaude sans être épaisse.'),
  p('Robe d’été à bretelles Sillage', 'ML-RO-04', 'Robe', 'Sillage', 'Femme', XS_XL, 'Imprimé fleurs jaunes', '100 % coton biologique', 'Lavage 30 °C', '55,00 €', '69,00 €', 'En stock', 'Robe courte évasée, bretelles réglables, doublée. Coton certifié biologique.'),
  p('Robe longue plissée Halcyne', 'ML-RO-05', 'Robe', 'Halcyne', 'Femme', 'XS, S, M', 'Vert sauge', '100 % polyester recyclé', 'Lavage 30 °C, ne pas repasser les plis', '119,00 €', '', 'Stock limité', 'Robe longue à plis soleil, col V, manches courtes. Ne se froisse pas en valise.'),
  p('Robe en jean Sillage', 'ML-RO-06', 'Robe', 'Sillage', 'Femme', 'S, M, L, XL', 'Bleu délavé', '100 % coton', 'Lavage 40 °C sur l’envers', '69,00 €', '', 'Rupture', 'Robe chemise en denim léger, boutons pression. Retour prévu sous trois semaines.'),
  // Chemises
  p('Chemise Oxford Linnéa homme', 'ML-CH-01', 'Chemise', 'Linnéa', 'Homme', S_XXL, 'Bleu ciel', '100 % coton Oxford', 'Lavage 40 °C, repassage facile', '59,00 €', '', 'En stock', 'Chemise coupe droite, col boutonné. La base d’une garde-robe, se porte avec ou sans cravate.'),
  p('Chemise en lin Linnéa homme', 'ML-CH-02', 'Chemise', 'Linnéa', 'Homme', S_XXL, 'Blanc', '100 % lin', 'Lavage 30 °C, repassage à la vapeur', '69,00 €', '', 'En stock', 'Chemise légère, col classique, coupe ample. Idéale par forte chaleur.'),
  p('Chemisier fluide Brume', 'ML-CH-03', 'Chemise', 'Brume', 'Femme', XS_XL, 'Rose poudré', '100 % viscose', 'Lavage main à 30 °C', '49,00 €', '', 'En stock', 'Chemisier col lavallière, manches longues resserrées aux poignets.'),
  p('Surchemise en velours Sillage', 'ML-CH-04', 'Chemise', 'Sillage', 'Homme', 'M, L, XL', 'Camel', '100 % coton velours côtelé', 'Lavage 30 °C sur l’envers', '79,00 €', '95,00 €', 'Stock limité', 'Surchemise épaisse, deux poches poitrine, se porte ouverte comme une veste légère.'),
  p('Chemise rayée Halcyne femme', 'ML-CH-05', 'Chemise', 'Halcyne', 'Femme', 'XS, S, M, L', 'Rayé bleu et blanc', '100 % coton biologique', 'Lavage 40 °C', '59,00 €', '', 'En stock', 'Chemise oversize à rayures fines, se porte rentrée ou nouée.'),
  // T-shirts
  p('T-shirt col rond Linnéa', 'ML-TS-01', 'T-shirt', 'Linnéa', 'Mixte', 'XS, S, M, L, XL, XXL', 'Blanc', '100 % coton biologique', 'Lavage 40 °C', '25,00 €', '', 'En stock', 'T-shirt épais (180 g/m²), coupe droite, ne se déforme pas au lavage. Existe en six couleurs en boutique.'),
  p('T-shirt col rond Linnéa noir', 'ML-TS-02', 'T-shirt', 'Linnéa', 'Mixte', 'XS, S, M, L, XL, XXL', 'Noir', '100 % coton biologique', 'Lavage 40 °C sur l’envers', '25,00 €', '', 'En stock', 'Le même t-shirt épais, en noir grand teint.'),
  p('T-shirt marinière Sillage', 'ML-TS-03', 'T-shirt', 'Sillage', 'Mixte', XS_XL, 'Rayé marine et écru', '100 % coton', 'Lavage 40 °C', '35,00 €', '', 'En stock', 'Marinière manches longues, encolure bateau, coton tricoté serré.'),
  p('T-shirt en lin Brume', 'ML-TS-04', 'T-shirt', 'Brume', 'Femme', 'XS, S, M, L', 'Terracotta', '100 % lin', 'Lavage 30 °C', '39,00 €', '', 'Stock limité', 'T-shirt ample en lin lavé, aspect légèrement froissé voulu.'),
  p('Polo piqué Halcyne', 'ML-TS-05', 'T-shirt', 'Halcyne', 'Homme', S_XXL, 'Vert bouteille', '100 % coton piqué', 'Lavage 40 °C', '45,00 €', '55,00 €', 'En stock', 'Polo manches courtes, col côtelé, deux boutons.'),
  // Pulls
  p('Pull col rond mérinos Linnéa', 'ML-PU-01', 'Pull', 'Linnéa', 'Mixte', XS_XL, 'Bleu marine', '100 % laine mérinos', 'Lavage main à froid, séchage à plat', '89,00 €', '', 'En stock', 'Maille fine qui ne gratte pas, chaude et respirante. Se glisse sous une veste.'),
  p('Pull torsadé Brume', 'ML-PU-02', 'Pull', 'Brume', 'Femme', 'S, M, L', 'Écru', '60 % laine, 40 % alpaga', 'Lavage main à froid, séchage à plat', '119,00 €', '', 'Stock limité', 'Grosse maille torsadée, col montant. Le plus chaud de la collection.'),
  p('Cardigan long Halcyne', 'ML-PU-03', 'Pull', 'Halcyne', 'Femme', XS_XL, 'Gris anthracite', '50 % laine, 50 % acrylique', 'Lavage 30 °C, programme laine', '75,00 €', '89,00 €', 'En stock', 'Gilet long sans boutons, deux poches, se porte ouvert.'),
  p('Pull camionneur Sillage', 'ML-PU-04', 'Pull', 'Sillage', 'Homme', 'M, L, XL, XXL', 'Vert kaki', '80 % laine, 20 % polyamide', 'Lavage main à froid', '99,00 €', '', 'En stock', 'Col zippé, coudières en suédine. Robuste, pour l’extérieur.'),
  p('Sweat à capuche Linnéa', 'ML-PU-05', 'Pull', 'Linnéa', 'Mixte', 'XS, S, M, L, XL, XXL', 'Gris chiné', '100 % coton biologique molletonné', 'Lavage 40 °C sur l’envers', '65,00 €', '', 'En stock', 'Sweat épais, intérieur gratté, poche kangourou.'),
  p('Pull cachemire col V Halcyne', 'ML-PU-06', 'Pull', 'Halcyne', 'Homme', 'S, M, L, XL', 'Bordeaux', '100 % cachemire', 'Lavage main à froid ou nettoyage à sec', '169,00 €', '', 'Rupture', 'Cachemire deux fils, col V. Retour prévu à la mi-février.'),
  // Jeans
  p('Jean droit Linnéa femme', 'ML-JE-01', 'Jean', 'Linnéa', 'Femme', '34, 36, 38, 40, 42, 44', 'Bleu brut', '99 % coton, 1 % élasthanne', 'Lavage 30 °C sur l’envers', '85,00 €', '', 'En stock', 'Taille haute, jambe droite, longueur 32. Toile de 12 oz légèrement extensible.'),
  p('Jean slim Linnéa homme', 'ML-JE-02', 'Jean', 'Linnéa', 'Homme', '38, 40, 42, 44, 46', 'Bleu foncé', '98 % coton, 2 % élasthanne', 'Lavage 30 °C sur l’envers', '85,00 €', '', 'En stock', 'Coupe ajustée de la cuisse à la cheville, longueur 32.'),
  p('Jean large Sillage', 'ML-JE-03', 'Jean', 'Sillage', 'Femme', '34, 36, 38, 40', 'Bleu clair', '100 % coton', 'Lavage 30 °C sur l’envers', '79,00 €', '95,00 €', 'Stock limité', 'Jambe large, taille haute, ourlet brut à couper à la longueur voulue.'),
  p('Jean regular Halcyne homme', 'ML-JE-04', 'Jean', 'Halcyne', 'Homme', '40, 42, 44, 46, 48', 'Noir', '100 % coton', 'Lavage 30 °C sur l’envers', '89,00 €', '', 'En stock', 'Coupe droite confortable, toile rigide qui se fait au corps.'),
  p('Jean mom Brume', 'ML-JE-05', 'Jean', 'Brume', 'Femme', '36, 38, 40, 42', 'Bleu délavé', '100 % coton recyclé', 'Lavage 30 °C sur l’envers', '75,00 €', '', 'En stock', 'Taille très haute, jambe fuselée, longueur cheville.'),
  // Pantalons
  p('Pantalon chino Linnéa homme', 'ML-PA-01', 'Pantalon', 'Linnéa', 'Homme', '38, 40, 42, 44, 46', 'Beige', '98 % coton, 2 % élasthanne', 'Lavage 40 °C', '69,00 €', '', 'En stock', 'Chino coupe droite, se porte en ville comme le week-end.'),
  p('Pantalon large en lin Brume', 'ML-PA-02', 'Pantalon', 'Brume', 'Femme', 'XS, S, M, L', 'Noir', '100 % lin', 'Lavage 30 °C', '79,00 €', '', 'En stock', 'Taille élastiquée, jambe très large, fluide et frais.'),
  p('Pantalon à pinces Halcyne', 'ML-PA-03', 'Pantalon', 'Halcyne', 'Femme', '34, 36, 38, 40, 42', 'Gris clair', '65 % polyester recyclé, 35 % viscose', 'Lavage 30 °C', '89,00 €', '', 'Stock limité', 'Pantalon de tailleur taille haute, pli marqué, coupe droite.'),
  p('Pantalon cargo Sillage', 'ML-PA-04', 'Pantalon', 'Sillage', 'Homme', 'M, L, XL', 'Vert olive', '100 % coton ripstop', 'Lavage 40 °C', '75,00 €', '89,00 €', 'En stock', 'Six poches, bas resserrés par un cordon, toile résistante.'),
  // Vestes
  p('Veste en jean Sillage', 'ML-VE-01', 'Veste', 'Sillage', 'Mixte', XS_XL, 'Bleu moyen', '100 % coton', 'Lavage 30 °C sur l’envers', '89,00 €', '', 'En stock', 'Veste denim classique, deux poches poitrine, boutons métal.'),
  p('Blazer déstructuré Halcyne', 'ML-VE-02', 'Veste', 'Halcyne', 'Femme', '34, 36, 38, 40, 42', 'Noir', '70 % laine, 30 % polyester', 'Nettoyage à sec', '149,00 €', '', 'En stock', 'Blazer sans épaulettes, un bouton, doublé. Tenue de bureau facile.'),
  p('Veste de travail Linnéa', 'ML-VE-03', 'Veste', 'Linnéa', 'Homme', 'S, M, L, XL', 'Bleu de travail', '100 % coton sergé', 'Lavage 40 °C', '99,00 €', '', 'Stock limité', 'Veste d’inspiration ouvrière, trois poches plaquées, se patine avec le temps.'),
  p('Veste matelassée légère Brume', 'ML-VE-04', 'Veste', 'Brume', 'Femme', XS_XL, 'Vert sauge', 'Extérieur polyamide recyclé, garnissage ouate', 'Lavage 30 °C', '95,00 €', '119,00 €', 'En stock', 'Veste sans col, piqûres en losange, se plie dans un sac. Mi-saison.'),
  // Manteaux
  p('Manteau long en laine Halcyne', 'ML-MA-01', 'Manteau', 'Halcyne', 'Femme', 'XS, S, M, L', 'Camel', '80 % laine, 20 % polyamide', 'Nettoyage à sec', '249,00 €', '', 'En stock', 'Manteau croisé mi-mollet, ceinture, doublure. Chaud jusqu’à environ 0 °C.'),
  p('Caban en drap de laine Linnéa', 'ML-MA-02', 'Manteau', 'Linnéa', 'Homme', 'S, M, L, XL', 'Bleu marine', '75 % laine, 25 % polyamide', 'Nettoyage à sec', '219,00 €', '259,00 €', 'Stock limité', 'Caban double boutonnage, col tempête, drap épais de 650 g/m².'),
  p('Parka imperméable Sillage', 'ML-MA-03', 'Manteau', 'Sillage', 'Mixte', XS_XL, 'Noir', 'Polyester recyclé enduit, doublure polaire', 'Lavage 30 °C', '179,00 €', '', 'En stock', 'Parka à capuche, coutures étanchées, colonne d’eau de 10 000 mm. Pluie et froid jusqu’à environ -5 °C.'),
  p('Doudoune Brume', 'ML-MA-04', 'Manteau', 'Brume', 'Femme', 'XS, S, M, L', 'Noir', 'Extérieur polyamide, garnissage 90 % duvet', 'Lavage 30 °C, séchage avec balles', '199,00 €', '', 'Rupture', 'Doudoune mi-longue à capuche, très chaude, se compresse dans sa housse. Retour prévu fin janvier.'),
  // Jupes
  p('Jupe midi plissée Halcyne', 'ML-JU-01', 'Jupe', 'Halcyne', 'Femme', XS_XL, 'Bleu nuit', '100 % polyester recyclé', 'Lavage 30 °C', '65,00 €', '', 'En stock', 'Jupe longueur mollet, plis fins, taille élastiquée.'),
  p('Jupe en jean Sillage', 'ML-JU-02', 'Jupe', 'Sillage', 'Femme', '34, 36, 38, 40', 'Bleu délavé', '100 % coton', 'Lavage 30 °C', '49,00 €', '', 'En stock', 'Jupe courte trapèze, cinq poches.'),
  p('Jupe portefeuille en lin Brume', 'ML-JU-03', 'Jupe', 'Brume', 'Femme', 'S, M, L', 'Écru', '100 % lin', 'Lavage 30 °C', '59,00 €', '75,00 €', 'Stock limité', 'Jupe mi-longue croisée, se noue sur le côté.'),
  // Chaussures
  p('Baskets en cuir Linnéa', 'ML-CS-01', 'Chaussures', 'Linnéa', 'Mixte', '36, 37, 38, 39, 40, 41, 42, 43, 44, 45', 'Blanc', 'Cuir pleine fleur, semelle caoutchouc', 'Nettoyer au chiffon humide', '119,00 €', '', 'En stock', 'Baskets basses minimalistes, semelle cousue. Taillent normalement.'),
  p('Bottines chelsea Halcyne', 'ML-CS-02', 'Chaussures', 'Halcyne', 'Femme', '36, 37, 38, 39, 40, 41', 'Noir', 'Cuir, semelle crantée', 'Cirage régulier', '149,00 €', '', 'Stock limité', 'Bottines à élastiques latéraux, talon de 3 cm. Taillent grand : prendre une pointure en dessous.'),
  p('Derbies en cuir Sillage', 'ML-CS-03', 'Chaussures', 'Sillage', 'Homme', '40, 41, 42, 43, 44, 45', 'Marron', 'Cuir, semelle gomme', 'Cirage régulier', '139,00 €', '159,00 €', 'En stock', 'Derbies à lacets, bout rond, confortables dès le premier jour.'),
  p('Espadrilles Brume', 'ML-CS-04', 'Chaussures', 'Brume', 'Mixte', '36, 37, 38, 39, 40, 41, 42, 43, 44', 'Bleu marine', 'Toile de coton, semelle jute', 'Ne pas laver en machine', '35,00 €', '', 'En stock', 'Espadrilles fabriquées en France, semelle jute doublée de caoutchouc.'),
  // Accessoires
  p('Écharpe en laine mérinos Linnéa', 'ML-AC-01', 'Accessoire', 'Linnéa', 'Mixte', 'Taille unique', 'Gris chiné', '100 % laine mérinos', 'Lavage main à froid', '45,00 €', '', 'En stock', 'Écharpe de 180 x 30 cm, douce, ne gratte pas.'),
  p('Bonnet côtelé Brume', 'ML-AC-02', 'Accessoire', 'Brume', 'Mixte', 'Taille unique', 'Moutarde', '50 % laine, 50 % acrylique', 'Lavage main à froid', '25,00 €', '', 'En stock', 'Bonnet à revers, maille côtelée.'),
  p('Ceinture en cuir Sillage', 'ML-AC-03', 'Accessoire', 'Sillage', 'Mixte', '85, 90, 95, 100, 105 cm', 'Cognac', 'Cuir pleine fleur', 'Nourrir le cuir une fois par an', '39,00 €', '', 'En stock', 'Ceinture de 3,5 cm de large, boucle laiton. Choisir la longueur de tour de taille plus 10 cm.'),
  p('Sac cabas en toile Linnéa', 'ML-AC-04', 'Accessoire', 'Linnéa', 'Mixte', 'Taille unique', 'Écru', '100 % coton épais', 'Lavage 30 °C', '29,00 €', '', 'En stock', 'Cabas de 40 x 38 cm avec poche intérieure zippée, anses longues pour l’épaule.'),
];

writeCatalogue(new URL('./', import.meta.url), 'maison-linnea', COLUMNS, ROWS);
