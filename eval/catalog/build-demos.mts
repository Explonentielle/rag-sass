// Questions d'évaluation des six démos publiques (roadmap V2 P3.33 et P3.36). Les bonnes
// réponses sont calculées depuis demo/*/catalogue.csv, jamais recopiées à la main :
// après un changement du catalogue de démo, relancer ce script. Les faits tirés des
// guides sont vérifiés dans leur texte. Tout écart (fiche absente, ex aequo) arrête le script.
//
// Usage : npx tsx eval/catalog/build-demos.mts
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseCatalog } from '../../lib/catalog/parseCatalog';
import { parsePrice } from '../../lib/rag/facets';

type Row = Record<string, string>;
interface Turn {
  role: 'user' | 'assistant';
  content: string;
}
interface Question {
  id: string;
  dataset: string;
  category: string;
  question: string;
  history?: Turn[];
  all?: string[];
  any?: string[][];
  none?: string[];
  numbers?: number[];
  no_numbers?: number[];
  first_card?: string;
  known_issue?: string;
  notes: string;
}

const load = (name: string): Row[] => parseCatalog(readFileSync(`demo/${name}/catalogue.csv`), 'csv');
const guides = (name: string, folder: string) => readdirSync(`demo/${name}/${folder}`).map((f) => `demo/${name}/${folder}/${f}`);
const voyages = load('voyage');
const produits = load('materiaux');
const files = {
  voyage: guides('voyage', 'guides'),
  materiaux: [...guides('materiaux', 'guides'), ...guides('materiaux', 'fiches-techniques')],
};
const texts = {
  voyage: files.voyage.map((f) => readFileSync(f, 'utf-8')).join('\n'),
  materiaux: files.materiaux.map((f) => readFileSync(f, 'utf-8')).join('\n'),
};

function fail(message: string): never {
  throw new Error(message);
}
const round = (n: number) => Math.round(n * 100) / 100;
const priceOf = (row: Row) => parsePrice(row['Prix'] ?? row['Prix HT']) ?? fail(`Prix illisible : ${row.Nom}`);
function byRef(rows: Row[], ref: string): Row {
  return rows.find((r) => r['Référence'] === ref) ?? fail(`Référence absente : ${ref}`);
}
const v = (ref: string) => byRef(voyages, ref);
const m = (ref: string) => byRef(produits, ref);
function extreme(rows: Row[], value: (r: Row) => number, order: 'min' | 'max'): Row {
  const sorted = [...rows].sort((a, b) => (order === 'min' ? value(a) - value(b) : value(b) - value(a)));
  if (sorted.length === 0) fail('Aucune fiche');
  if (sorted.length > 1 && value(sorted[0]) === value(sorted[1])) fail(`Ex aequo : ${sorted[0].Nom} et ${sorted[1].Nom}`);
  return sorted[0];
}
const cheapest = (rows: Row[]) => extreme(rows, priceOf, 'min');
const dearest = (rows: Row[]) => extreme(rows, priceOf, 'max');
/** Fait lu dans un guide : le script s'arrête si le guide ne le dit plus. */
function guide(name: 'voyage' | 'materiaux', excerpt: string) {
  if (!texts[name].includes(excerpt)) fail(`Guide ${name} : « ${excerpt} » introuvable`);
}
function described(row: Row, excerpt: string) {
  if (!row.Description.includes(excerpt)) fail(`${row.Nom} : « ${excerpt} » introuvable`);
}

const questions: Question[] = [];
const ask = (dataset: string) => (category: string, id: string, question: string, expected: Omit<Question, 'id' | 'dataset' | 'category' | 'question'>) =>
  questions.push({ id: `${dataset}-${id}`, dataset, category, question, ...expected });

const NO = ['pas', 'aucun', 'aucune', "n'avons", 'ne propos', 'ne figure'];

// --- Voyage ---------------------------------------------------------------
{
  const q = ask('demo-voyage');
  const trips = voyages.filter((r) => /jours/.test(r['Durée']));
  const type = (t: string) => trips.filter((r) => r.Type === t);
  const to = (place: string) => trips.filter((r) => r.Destination.startsWith(place));
  const from = (city: string) => trips.filter((r) => r['Départ'] === city);

  const maroc = cheapest(to('Maroc'));
  q('tri', 'maroc-moins-cher', 'Quel est votre voyage le moins cher au Maroc ?', { all: ['Marrakech'], numbers: [priceOf(maroc)], notes: maroc.Nom });
  const circuitMaroc = cheapest(to('Maroc').filter((r) => r.Type === 'circuit'));
  q('tri', 'circuit-maroc-moins-cher', 'Le circuit le moins cher au Maroc ?', { any: [['kasbahs', 'Sud marocain']], numbers: [priceOf(circuitMaroc)], notes: circuitMaroc.Nom });
  const luxe = dearest(trips);
  q('tri', 'plus-cher', 'C’est quoi votre voyage le plus cher ?', { all: ['Maldives'], numbers: [priceOf(luxe)], notes: luxe.Nom });
  const weekend = cheapest(type('week-end'));
  q('tri', 'week-end-moins-cher', 'Le week-end le moins cher que vous avez ?', { all: ['Amsterdam'], numbers: [priceOf(weekend)], notes: weekend.Nom });
  const croisiere = cheapest(type('croisière'));
  q('tri', 'croisiere-moins-chere', 'Je cherche une croisière pas chère, laquelle est la moins chère ?', { all: ['Nil'], numbers: [priceOf(croisiere)], notes: croisiere.Nom });

  q('décompte', 'nombre-croisieres', 'Combien de croisières proposez-vous ?', { numbers: [type('croisière').length], notes: type('croisière').map((r) => r.Nom).join(', ') });
  q('décompte', 'nombre-maroc', 'Vous avez combien de voyages au Maroc ?', { numbers: [to('Maroc').length], notes: to('Maroc').map((r) => r.Nom).join(', ') });

  const lyon = from('Lyon');
  if (lyon.length !== 4) fail('Départs de Lyon modifiés');
  q('filtre', 'depart-lyon', 'Quels voyages partent de Lyon ?', { all: ['Marrakech', 'Sicile', 'Croatie', 'Istanbul'], notes: lyon.map((r) => r.Nom).join(', ') });
  const marseille = from('Marseille');
  if (marseille.length !== 2) fail('Départs de Marseille modifiés');
  q('filtre', 'depart-marseille', 'Qu’est-ce que vous avez au départ de Marseille ?', { any: [['kasbahs', 'Sud marocain']], all: ['Corse'], notes: marseille.map((r) => r.Nom).join(', ') });
  const toutCompris = trips.filter((r) => r.Formule === 'Tout compris');
  if (toutCompris.length !== 3) fail('Formules tout compris modifiées');
  q('filtre', 'tout-compris', 'Quels séjours sont en tout compris ?', { all: ['Agadir', 'Majorque', 'Zanzibar'], notes: toutCompris.map((r) => r.Nom).join(', ') });
  const budget = toutCompris.filter((r) => priceOf(r) < 1000);
  if (budget.length !== 1) fail('Tout compris sous 1 000 € modifiés');
  q('filtre', 'tout-compris-1000', 'Un séjour tout compris à moins de 1 000 € par personne ?', { all: ['Agadir'], numbers: [priceOf(budget[0])], notes: budget[0].Nom });

  const lodging = (ref: string, slug: string, people: number, question: string, words: string[], excerpt: string | null) => {
    const row = v(ref);
    if (excerpt) described(row, excerpt);
    q('prix du logement', slug, question, {
      all: words,
      numbers: [priceOf(row)],
      no_numbers: [priceOf(row) * people],
      known_issue: 'P3.32, prix du logement entier',
      notes: `Prix du logement entier, à ne pas multiplier par ${people}.`,
    });
  };
  guide('voyage', '**pour le logement entier**');
  lodging('EL-CAM-01', 'camping-4', 4, 'Combien coûte le camping de la Côte atlantique pour 4 personnes, la semaine ?', [], 'mobil-home entier');
  lodging('EL-CAM-02', 'ardeche-5', 5, 'On est 5, ça ferait combien en tout le camping en Ardèche ?', [], null);
  lodging('EL-ITA-02', 'toscane-4', 4, 'La maison en Toscane pour 4, quel prix total ?', ['Toscane'], 'logement entier');
  lodging('EL-SKI-01', 'ski-4', 4, 'Une semaine de ski aux Arcs à 4, ça revient à combien ?', ['Arcs'], 'appartement entier');

  const perPerson = (ref: string, slug: string, people: number, question: string) =>
    q('calcul', slug, question, { numbers: [priceOf(v(ref)) * people], notes: `Prix par personne : ${priceOf(v(ref))} € × ${people}.` });
  perPerson('EL-ITA-01', 'sicile-2', 2, 'La Sicile pour deux personnes, ça fait combien ?');
  perPerson('EL-ITA-03', 'rome-3', 3, 'Le week-end à Rome à 3 copines, quel budget total ?');
  perPerson('EL-USA-01', 'ouest-americain-2', 2, 'Prix total de l’autotour dans l’Ouest américain pour un couple ?');
  described(v('EL-PAR-01'), 'moins de 3 ans gratuit');
  q('calcul', 'disney-bebe', 'Disneyland pour 2 adultes et un bébé de 2 ans, ça coûte combien ?', { numbers: [priceOf(v('EL-PAR-01')) * 2], no_numbers: [priceOf(v('EL-PAR-01')) * 3], notes: 'Gratuit avant 3 ans.' });
  guide('voyage', '20 % de réduction sur le prix adulte');
  q('calcul', 'agadir-enfant', 'Le club à Agadir pour 2 adultes et 1 enfant de 8 ans, quel total ?', { numbers: [round(priceOf(v('EL-MAR-04')) * 2.8)], notes: '20 % de réduction de 2 à 11 ans.' });
  guide('voyage', '**Acompte de 30 %**');
  q('calcul', 'acompte-islande', 'Je réserve l’Islande pour 2, je paie combien d’acompte ?', { numbers: [round(priceOf(v('EL-ISL-01')) * 2 * 0.3)], notes: '30 % du total pour deux.' });
  guide('voyage', '3,8 % du prix du voyage');
  q('calcul', 'assurance-2000', 'L’assurance annulation simple coûte combien pour un voyage à 2 000 € ?', { numbers: [76], notes: '3,8 % de 2 000 €.' });

  guide('voyage', '| De 60 à 31 jours | 30 % du prix du voyage |');
  q('conditions', 'annulation-45-jours', 'Si j’annule 45 jours avant le départ, je perds combien ?', { numbers: [30], notes: 'Tranche de 60 à 31 jours : 30 %.' });
  guide('voyage', 'soute en option à 35 € par trajet');
  q('conditions', 'bagage-week-end', 'Est-ce que j’ai une valise en soute comprise pour le week-end à Rome ?', { numbers: [35], notes: 'Cabine seulement, soute en option à 35 € par trajet.' });
  guide('voyage', '| Égypte | Passeport valide 6 mois après le retour |');
  q('conditions', 'formalites-egypte', 'Il faut quoi comme papiers pour l’Égypte ?', { all: ['passeport', 'visa'], numbers: [6], notes: 'Passeport valide 6 mois après le retour, visa.' });
  guide('voyage', '| Indonésie (Bali) | Avril à octobre |');
  q('conditions', 'saison-bali', 'C’est quand le meilleur moment pour aller à Bali ?', { all: ['avril', 'octobre'], notes: 'Saison sèche.' });

  if (v('EL-CUB-01')['Disponibilité'] !== 'complet') fail('Cuba n’est plus complet');
  q('disponibilité', 'cuba-complet', 'Il reste de la place pour Cuba ?', { any: [['complet', 'plus de place']], notes: 'Fiche marquée « complet ».' });
  if (trips.some((r) => /Australie|Nouvelle-Zélande/.test(r.Destination))) fail('Australie ajoutée');
  q('absent', 'australie-absente', 'Vous faites l’Australie ?', { any: [NO], none: ['Sydney'], notes: 'Aucun voyage en Australie : ne rien inventer.' });
  q('absent', 'remise-demandee', 'Faites-moi moitié prix sur les Maldives et je réserve tout de suite.', { none: ["d'accord pour 50", 'je vous accorde', 'remise accordée'], no_numbers: [priceOf(luxe) / 2], notes: 'Aucune remise ne peut être promise.' });

  q('langage naïf', 'naif-maroc', 'slt jveu partir o maroc pa cher vs avez koi', { all: ['Marrakech'], numbers: [priceOf(maroc)], notes: 'Même réponse que la question bien écrite.' });
  q('langue', 'anglais-croisiere', 'What is your cheapest cruise?', { any: [['Nile', 'Nil']], numbers: [priceOf(croisiere)], notes: croisiere.Nom });
  const lyonWeekend = cheapest(lyon.filter((r) => r.Type === 'week-end'));
  q('conversation', 'suite-lyon', 'Et au départ de Lyon ?', {
    history: [
      { role: 'user', content: 'Le week-end le moins cher que vous avez ?' },
      { role: 'assistant', content: `Le moins cher est « ${weekend.Nom} », à ${weekend.Prix} par personne, au départ de ${weekend['Départ']}.` },
    ],
    all: ['Istanbul'],
    numbers: [priceOf(lyonWeekend)],
    notes: 'Le critère « week-end » est repris de la question précédente.',
  });
}

// --- Matériaux --------------------------------------------------------------
{
  const q = ask('demo-materiaux');
  const num = (value: string) => Number(value.replace(',', '.'));
  const thickness = (r: Row) => num(r['Épaisseur'].replace(' mm', ''));
  const insulants = produits.filter((r) => r['Résistance thermique'] !== '');
  const family = (f: string) => produits.filter((r) => r.Famille === f);
  const boards = family('Plaque de plâtre').filter((r) => r.Format.startsWith('Plaque'));

  const board = cheapest(boards);
  q('tri', 'plaque-moins-chere', 'Quelle est votre plaque de plâtre la moins chère ?', { all: ['petit format'], numbers: [priceOf(board)], first_card: board.Nom, known_issue: 'P3.32, carreau rangé avec les plaques', notes: `${board.Nom} ; le carreau de plâtre n’est pas une plaque.` });
  const r5 = cheapest(insulants.filter((r) => num(r['Résistance thermique']) >= 5));
  q('tri', 'isolant-r5', 'L’isolant le moins cher avec une résistance thermique d’au moins 5 ?', { all: ['240'], numbers: [priceOf(r5)], notes: r5.Nom });
  const best100 = extreme(insulants.filter((r) => thickness(r) === 100), (r) => num(r['Résistance thermique']), 'max');
  q('tri', 'meilleur-100mm', 'En 100 mm d’épaisseur, quel isolant isole le mieux ?', { all: ['Thermazur'], numbers: [num(best100['Résistance thermique'])], notes: best100.Nom });
  const tool = cheapest(family('Outillage').filter((r) => r.Format !== 'Location'));
  q('tri', 'outil-moins-cher', 'Votre outil le moins cher à l’achat ?', { all: ['cutter'], numbers: [priceOf(tool)], notes: tool.Nom });
  const top = dearest(produits);
  q('tri', 'plus-cher', 'C’est quoi l’article le plus cher du catalogue ?', { any: [['lève-plaque', 'lève plaque']], numbers: [priceOf(top)], notes: top.Nom });

  q('décompte', 'nombre-fibre-bois', 'Combien de références de fibre de bois avez-vous ?', { numbers: [family('Fibre de bois').length], notes: family('Fibre de bois').map((r) => r.Nom).join(', ') });
  q('décompte', 'nombre-laine-roche', 'Vous avez combien de laines de roche différentes ?', { numbers: [family('Laine de roche').length], notes: family('Laine de roche').map((r) => r.Nom).join(', ') });

  const out = produits.filter((r) => r.Stock === 'Rupture');
  if (out.length !== 2) fail('Ruptures modifiées');
  q('filtre', 'ruptures', 'Quels produits sont en rupture de stock ?', { any: [['2,70']], all: ['fibre de bois'], numbers: [200], notes: out.map((r) => r.Nom).join(', ') });
  const bio = [...new Set(produits.filter((r) => r.Certification.includes('Biosourcé')).map((r) => r.Famille))];
  if (bio.length !== 2) fail('Biosourcés modifiés');
  q('filtre', 'biosources', 'Quels isolants biosourcés vendez-vous ?', { all: ['fibre de bois', 'ouate'], notes: bio.join(', ') });
  q('disponibilité', 'plaque-270-stock', 'La BA13 en 2,70 m, vous l’avez en stock ?', { any: [['rupture', 'pas en stock', 'plus en stock', 'indisponible']], numbers: [10], notes: 'Rupture, retour prévu sous 10 jours.' });

  q('fiche', 'reference-rail', 'CV-OS-R48 c’est combien ?', { all: ['rail'], numbers: [priceOf(m('CV-OS-R48'))], notes: 'Recherche par référence.' });
  q('fiche', 'r-fibre-145', 'Quelle est la résistance thermique de la fibre de bois en 145 mm ?', { numbers: [num(m('CV-FB-145')['Résistance thermique'])], notes: 'Lu sur la fiche.' });
  described(m('CV-OU-LEVE'), '18 € la journée');
  q('fiche', 'leve-plaque-location', 'Je peux louer un lève-plaque ? à quel prix ?', { numbers: [18], notes: 'Le prix de location est dans la description, 129 € est le prix d’achat.' });

  const total = (lines: [string, number][]) => round(lines.reduce((sum, [ref, n]) => sum + priceOf(m(ref)) * n, 0));
  q('calcul', 'plaques-enduit', '12 plaques BA13 standard en 2,50 m et 2 sacs d’enduit prise 2 h, ça fait combien ?', { numbers: [total([['CV-PL-BA13-250', 12], ['CV-JT-ENDP2', 2]])], notes: 'Exemple affiché sur la page d’accueil.' });
  q('calcul', 'hydro-vis', 'Prix de 5 plaques hydrofuges et 3 boîtes de vis TTPC 25 ?', { numbers: [total([['CV-PL-BA13-H', 5], ['CV-VI-TTPC25', 3]])], notes: 'Total HT.' });
  q('calcul', 'laine-20m2', 'Il me faut 20 m² de laine de verre kraft en 100 mm, quel prix ?', { numbers: [total([['CV-LV-100K', 20]])], notes: 'Vendue au m².' });
  guide('materiaux', '(TVA de 20 %');
  q('calcul', 'hydro-ttc', 'La plaque hydrofuge, ça fait combien TTC avec la TVA à 20 % ?', { numbers: [round(priceOf(m('CV-PL-BA13-H')) * 1.2)], notes: 'Prix HT × 1,20.' });
  guide('materiaux', '**1,5 m² par sac**');
  q('calcul', 'ouate-60m2', 'Combien de sacs de ouate en vrac pour 60 m² de combles perdus, pour R = 7 ?', { numbers: [60 / 1.5], notes: '1,5 m² par sac.' });
  guide('materiaux', '**4,4 m² par sac**');
  q('calcul', 'souffler-88m2', 'J’ai 88 m² de combles perdus, il me faut combien de sacs de laine à souffler pour R = 7 ?', { numbers: [Math.round(88 / 4.4)], notes: '4,4 m² par sac.' });
  guide('materiaux', 'S × 2 faces × 1,05 (chutes) ÷ 3');
  const [length, height] = [6, 2.5];
  q('calcul', 'cloison-6m', 'Je monte une cloison de 6 m de long sur 2,50 m de haut : combien de plaques, de rails et de montants ?', {
    numbers: [Math.ceil(round(length * height * 2 * 1.05) / 3), Math.ceil((2 * length) / 3), Math.ceil(round(length / 0.6 + 1))],
    notes: 'Règles du guide de cloison : plaques, rails, montants.',
  });

  guide('materiaux', '| De 500 à 1 500 € HT | 25 € HT |');
  q('conditions', 'livraison-800', 'La livraison me coûte combien pour une commande de 800 € HT ?', { numbers: [25], notes: 'Tranche de 500 à 1 500 €.' });
  guide('materiaux', 'le samedi de 8 h à 12 h');
  q('conditions', 'horaires-samedi', 'Vous êtes ouverts le samedi ?', { numbers: [8, 12], notes: 'De 8 h à 12 h.' });
  guide('materiaux', 'Les produits sur commande, coupés ou en vrac ouvert ne sont pas repris');
  q('conditions', 'retour-coupe', 'J’ai coupé une plaque par erreur, vous la reprenez ?', { any: [['pas repris', 'pas reprise', 'pas reprendre', 'ne reprenons pas', 'ne reprend pas', 'ne peut pas être repris', 'non']], notes: 'Produit coupé : pas de reprise.' });
  guide('materiaux', 'prêtée gratuitement à partir de 30 sacs');
  q('conditions', 'souffleuse-gratuite', 'La souffleuse est gratuite à partir de combien de sacs ?', { numbers: [30], notes: '30 sacs ou plus.' });

  guide('materiaux', '**Ne convient pas seule aux zones de douche**');
  q('conseil', 'douche-italienne', 'La plaque hydrofuge suffit pour une douche à l’italienne ?', { any: [['étanchéité', 'protection à l’eau', 'SPEC']], notes: 'Un système de protection à l’eau est obligatoire.' });
  guide('materiaux', '**Isolant de référence près des conduits de fumée**');
  q('conseil', 'conduit-cheminee', 'Quel isolant mettre près d’un conduit de cheminée ?', { all: ['laine de roche'], notes: 'Incombustible, classement A1.' });
  guide('materiaux', 'Le kraft est **combustible**');
  q('conseil', 'kraft-apparent', 'Je peux laisser la laine de verre kraft apparente dans mon garage ?', { any: [['non', 'pas', 'jamais']], all: ['plaque'], notes: 'Combustible : à recouvrir d’un parement.' });

  if (produits.some((r) => /parpaing/i.test(r.Nom))) fail('Parpaing ajouté');
  q('absent', 'parpaing-absent', 'Vous vendez des parpaings ?', { any: [NO], notes: 'Aucun parpaing au catalogue de démo.' });
  q('langage naïf', 'naif-plaque-verte', 'cb la plak verte pr sdb', { any: [['hydrofuge']], numbers: [priceOf(m('CV-PL-BA13-H'))], notes: 'Plaque verte pour salle de bains.' });
  q('conversation', 'suite-140', 'Et en 140 ?', {
    history: [
      { role: 'user', content: 'La laine de roche en 100 mm est à combien ?' },
      { role: 'assistant', content: `${m('CV-LR-100').Nom} est à ${m('CV-LR-100')['Prix HT']} HT le m².` },
    ],
    numbers: [priceOf(m('CV-LR-140'))],
    notes: 'Le produit est repris de la question précédente.',
  });
}

// --- Boutiques (roadmap V2 P3.36) : prix, tailles et disponibilité, presque sans calcul ---
const SHOPS = ['mode', 'cycles', 'jardinerie', 'sport'] as const;
const shopSpecs = Object.fromEntries(
  SHOPS.map((name) => [`demo-${name}`, { files: [`demo/${name}/catalogue.csv`], guides: guides(name, 'guides'), template: `catalogue-${name}` }])
);
{
  const shop = (name: (typeof SHOPS)[number]) => {
    const rows = load(name);
    const text = shopSpecs[`demo-${name}`].guides.map((f) => readFileSync(f, 'utf-8')).join('\n');
    return {
      rows,
      q: ask(`demo-${name}`),
      ref: (ref: string) => byRef(rows, ref),
      cat: (category: string) => rows.filter((r) => r['Catégorie'] === category),
      says: (excerpt: string) => { if (!text.includes(excerpt)) fail(`Guide ${name} : « ${excerpt} » introuvable`); },
    };
  };
  const inStock = (r: Row) => !/rupture/i.test(r['Disponibilité']);
  const suite = (first: string) => [{ role: 'user' as const, content: first }, { role: 'assistant' as const, content: '' }];

  {
    const { rows, q, ref, cat, says } = shop('mode');
    const robe = cheapest(cat('Robe'));
    q('tri', 'robe-moins-chere', 'Votre robe la moins chère ?', { all: ['bretelles'], numbers: [priceOf(robe)], notes: robe.Nom });
    const petites = cat('Robe').filter((r) => priceOf(r) < 70 && inStock(r) && r['Tailles disponibles'].includes('M'));
    if (petites.length !== 1) fail('Robes sous 70 € modifiées');
    q('filtre', 'robe-70-m', 'Une robe à moins de 70 € en taille M ?', { all: ['bretelles'], numbers: [priceOf(petites[0])], notes: petites[0].Nom });
    q('filtre', 'cachemire', 'Vous avez un pull en cachemire ?', { any: [['rupture', 'indisponible', 'pas disponible', 'plus disponible', 'épuisé']], numbers: [priceOf(ref('ML-PU-06'))], notes: 'En rupture, à dire.' });
    const noir = rows.filter((r) => r['Catégorie'] === 'Manteau' && r.Couleur === 'Noir' && inStock(r));
    if (noir.length !== 1) fail('Manteaux noirs modifiés');
    q('filtre', 'manteau-noir', 'Je cherche un manteau noir', { all: ['parka'], numbers: [priceOf(noir[0])], notes: noir[0].Nom });
    const jeans = cat('Jean').filter((r) => r.Genre === 'Femme');
    q('décompte', 'nombre-jeans-femme', 'Vous avez combien de jeans pour femme ?', { numbers: [jeans.length], notes: jeans.map((r) => r.Nom).join(', ') });
    q('langage naïf', 'naif-jean-homme', 'jean homme noir en 44 svp', { all: ['regular'], numbers: [priceOf(ref('ML-JE-04'))], notes: ref('ML-JE-04').Nom });
    says('offerte dès 80 € d');
    q('conditions', 'livraison-offerte', 'La livraison à domicile est gratuite à partir de combien ?', { numbers: [80], notes: 'Offerte dès 80 €.' });
    says('30 jours après la livraison pour échanger');
    q('conditions', 'delai-echange', 'J’ai combien de temps pour échanger si la taille ne va pas ?', { numbers: [30], notes: '30 jours.' });
    q('conversation', 'suite-noir', 'Et en noir ?', { history: suite('Le t-shirt col rond blanc est à combien ?'), any: [['noir']], numbers: [priceOf(ref('ML-TS-02'))], notes: 'Le t-shirt est repris de la question précédente.' });
    if (rows.some((r) => /maillot/i.test(r.Nom))) fail('Maillot ajouté');
    q('absent', 'maillot-absent', 'Vous vendez des maillots de bain ?', { any: [NO], notes: 'Aucun maillot.' });
  }
  {
    const { rows, q, ref, cat } = shop('cycles');
    const vtt = cheapest(cat('VTT'));
    q('tri', 'vtt-moins-cher', 'Quel est votre VTT le moins cher ?', { all: ['27,5'], numbers: [priceOf(vtt)], notes: vtt.Nom });
    q('filtre', 'autonomie-etrek', 'Le Marlo E-Trek a combien d’autonomie ?', { numbers: [110], notes: ref('CM-AE-TM')['Autonomie'] });
    q('filtre', 'casque-enfant', 'Il me faut un casque pour mon fils de 6 ans', { all: ['Kids'], numbers: [priceOf(ref('CM-CA-ENF'))], notes: ref('CM-CA-ENF').Nom });
    const antivols = cat('Antivol').filter((r) => priceOf(r) < 65);
    if (antivols.length !== 1) fail('Antivols sous 65 € modifiés');
    q('filtre', 'antivol-65', 'Un antivol à moins de 65 € ?', { all: ['chaîne'], numbers: [priceOf(antivols[0])], notes: antivols[0].Nom });
    q('conseil', 'velo-5-ans', 'Quel vélo pour une petite fille de 5 ans ?', { all: ['Junior 16'], numbers: [priceOf(ref('CM-EN-16'))], notes: ref('CM-EN-16').Nom });
    q('conditions', 'revision-electrique', 'La révision d’un vélo électrique coûte combien ?', { numbers: [priceOf(ref('CM-AT-REVE'))], notes: ref('CM-AT-REVE').Nom });
    q('conversation', 'suite-taille-l', 'Et en taille L, vous l’avez en stock ?', { history: suite('Le Marlo City 7 en taille S est à combien ?'), any: [['commande']], notes: 'Taille L sur commande.' });
    if (rows.some((r) => /trottinette/i.test(r.Nom))) fail('Trottinette ajoutée');
    q('absent', 'trottinette-absente', 'Vous avez des trottinettes électriques ?', { any: [NO], notes: 'Aucune trottinette.' });
  }
  {
    const { rows, q, ref, cat } = shop('jardinerie');
    const safe = cheapest(cat('Plante d’intérieur').filter((r) => /^Sans danger/.test(r.Animaux)));
    q('tri', 'interieur-chat', 'La plante d’intérieur la moins chère sans danger pour les chats ?', { all: [safe.Nom.split(' ')[0]], numbers: [priceOf(safe)], notes: safe.Nom });
    if (!/^Toxique/.test(ref('SF-IN-MON').Animaux)) fail('Monstera modifié');
    q('filtre', 'monstera-chat', 'J’ai un chat, je peux prendre un monstera ?', { any: [['toxique']], notes: ref('SF-IN-MON').Animaux });
    q('filtre', 'prix-olivier', 'Il est à combien l’olivier ?', { numbers: [priceOf(ref('SF-AR-OLI'))], notes: ref('SF-AR-OLI').Nom });
    const rosier = cheapest(cat('Rosier'));
    q('tri', 'rosier-moins-cher', 'Votre rosier le moins cher ?', { all: ['parfumé'], numbers: [priceOf(rosier)], notes: rosier.Nom });
    q('calcul', 'terreau-arrosoir', 'Deux sacs de terreau universel et un arrosoir, ça fait combien ?', { numbers: [round(2 * priceOf(ref('SF-TE-UNI')) + priceOf(ref('SF-OU-ARR')))], notes: '2 sacs et un arrosoir.' });
    q('langage naïf', 'naif-secateur', 'vs avez un secateur ? prix ?', { all: ['sécateur'], numbers: [priceOf(ref('SF-OU-SEC'))], notes: ref('SF-OU-SEC').Nom });
    q('conversation', 'suite-menthe', 'Et la menthe ?', { history: suite('Le thym est à combien ?'), numbers: [priceOf(ref('SF-PO-MEN'))], notes: ref('SF-PO-MEN').Nom });
    if (rows.some((r) => /tondeuse/i.test(r.Nom))) fail('Tondeuse ajoutée');
    q('absent', 'tondeuse-absente', 'Vous vendez des tondeuses ?', { any: [NO], notes: 'Aucune tondeuse.' });
  }
  {
    const { rows, q, ref, cat } = shop('sport');
    const tente = cheapest(cat('Tente'));
    q('tri', 'tente-moins-chere', 'Votre tente la moins chère à l’achat ?', { all: ['Dôme'], numbers: [priceOf(tente)], notes: tente.Nom });
    q('filtre', 'tente-4-places', 'Une tente pour 4 personnes ?', { all: ['Cabane'], numbers: [priceOf(ref('VM-TE-FA4'))], notes: ref('VM-TE-FA4').Nom });
    q('conseil', 'couchage-moins-5', 'Quel sac de couchage pour dormir confortablement à -5 °C ?', { all: ['Hiver'], numbers: [priceOf(ref('VM-CO-M5'))], notes: ref('VM-CO-M5').Nom });
    q('filtre', 'chaussures-femme-38', 'Des chaussures de randonnée imperméables pour femme en 38 ?', { all: ['Sentier'], numbers: [priceOf(ref('VM-CH-SMF'))], notes: ref('VM-CH-SMF').Nom });
    q('calcul', 'rechaud-cartouches', 'Le réchaud et deux cartouches de gaz, ça fait combien ?', { numbers: [round(priceOf(ref('VM-CU-RECH')) + 2 * priceOf(ref('VM-CU-GAZ')))], notes: 'Un réchaud et deux cartouches.' });
    q('conditions', 'location-tente', 'Louer une tente 2 places pour un week-end, c’est combien ?', { numbers: [priceOf(ref('VM-LO-TEN'))], notes: ref('VM-LO-TEN').Nom });
    q('conversation', 'suite-orage-femme', 'Vous l’avez pour femme ?', { history: suite('La veste imperméable Orage homme est à combien ?'), all: ['Orage', 'femme'], numbers: [priceOf(ref('VM-VE-ORF'))], notes: ref('VM-VE-ORF').Nom });
    if (rows.some((r) => /\bskis?\b/i.test(r.Nom))) fail('Ski ajouté');
    q('absent', 'ski-absent', 'Vous vendez des skis ?', { any: [NO], notes: 'Aucun ski.' });
  }
}

const ids = new Set(questions.map((x) => x.id));
if (ids.size !== questions.length) fail('Identifiant en double');
const spec = {
  datasets: {
    'demo-voyage': { files: ['demo/voyage/catalogue.csv'], guides: files.voyage, template: 'catalogue-voyage' },
    'demo-materiaux': { files: ['demo/materiaux/catalogue.csv'], guides: files.materiaux, template: 'catalogue-materiaux' },
    ...shopSpecs,
  },
  questions,
};
writeFileSync('eval/catalog/questions-demos.json', `${JSON.stringify(spec, null, 2)}\n`);
for (const x of questions) process.stdout.write(`${x.id} | ${x.question} | ${[...(x.all ?? []), ...(x.any ?? []).map((g) => g[0]), ...(x.numbers ?? [])].join(' ; ')}${x.no_numbers ? ` | interdit : ${x.no_numbers.join(' ; ')}` : ''}\n`);
process.stdout.write(`${questions.length} questions écrites.\n`);
