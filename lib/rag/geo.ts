// Géographie des critères structurés (roadmap V2 P3.1) : une fiche
// « Péninsule Ibérique > Canaries > Lanzarote » doit répondre à « Espagne »,
// « Europe » ; une fiche « Turquie > Istanbul » à « Asie ». Chaque ligne :
// `Nom [= synonyme | synonyme] [< parent, parent]`, les parents étant
// eux-mêmes des lieux de la table (résolus de proche en proche).
const PLACES = `
Europe
Afrique
Asie
Amérique
Océanie
Amérique du Nord < Amérique
Amérique du Sud = Amérique latine < Amérique
Amérique centrale < Amérique
Caraïbes = Antilles | Mer des Caraïbes < Amérique
Moyen-Orient = Proche-Orient
Méditerranée = Bassin méditerranéen | Mer Méditerranée
Maghreb = Afrique du Nord < Afrique
Scandinavie = Pays nordiques < Europe
Balkans < Europe
Pays baltes < Europe
Péninsule ibérique < Europe
Océan Indien
Outre-mer = DOM-TOM | DOM

France < Europe
Corse < France, Méditerranée
Côte d'Azur = Riviera française < France, Méditerranée
Provence < France
Guadeloupe < France, Caraïbes, Outre-mer
Martinique < France, Caraïbes, Outre-mer
Réunion = La Réunion | Île de la Réunion < France, Océan Indien, Afrique, Outre-mer
Mayotte < France, Océan Indien, Afrique, Outre-mer
Guyane = Guyane française < France, Amérique du Sud, Outre-mer
Polynésie française = Polynésie < Océanie, Outre-mer
Tahiti < Polynésie française
Bora Bora < Polynésie française
Nouvelle-Calédonie < Océanie, Outre-mer
Saint-Martin < Caraïbes
Saint-Barthélemy = Saint-Barth < Caraïbes, Outre-mer
Monaco < Europe, Méditerranée

Espagne < Europe, Méditerranée, Péninsule ibérique
Canaries = Îles Canaries < Espagne
Ténérife = Tenerife < Canaries
Lanzarote < Canaries
Fuerteventura < Canaries
Grande Canarie = Gran Canaria < Canaries
Baléares = Îles Baléares < Espagne
Majorque = Mallorca < Baléares
Minorque = Menorca < Baléares
Ibiza < Baléares
Andalousie < Espagne
Catalogne < Espagne
Costa Brava < Catalogne
Costa del Sol < Andalousie
Portugal < Europe, Péninsule ibérique
Madère < Portugal
Açores < Portugal
Algarve < Portugal
Andorre < Europe
Italie < Europe, Méditerranée
Sicile < Italie
Sardaigne < Italie
Toscane < Italie
Pouilles < Italie
Malte < Europe, Méditerranée
Grèce < Europe, Méditerranée
Crète < Grèce
Rhodes < Grèce
Corfou < Grèce
Santorin = Santorini < Grèce
Cyclades < Grèce
Kos < Grèce
Zante = Zakynthos < Grèce
Chypre < Europe, Méditerranée
Croatie < Europe, Méditerranée, Balkans
Monténégro < Europe, Méditerranée, Balkans
Albanie < Europe, Méditerranée, Balkans
Slovénie < Europe, Balkans
Serbie < Europe, Balkans
Bosnie-Herzégovine = Bosnie < Europe, Balkans
Macédoine du Nord = Macédoine < Europe, Balkans
Bulgarie < Europe, Balkans
Roumanie < Europe
Hongrie < Europe
Autriche < Europe
Suisse < Europe
Allemagne < Europe
Belgique < Europe
Pays-Bas = Hollande < Europe
Luxembourg < Europe
Royaume-Uni = Grande-Bretagne | Angleterre | UK < Europe
Écosse < Royaume-Uni
Pays de Galles < Royaume-Uni
Irlande du Nord < Royaume-Uni
Irlande < Europe
Islande < Europe, Scandinavie
Norvège < Europe, Scandinavie
Suède < Europe, Scandinavie
Finlande < Europe, Scandinavie
Danemark < Europe, Scandinavie
Laponie < Scandinavie
Pologne < Europe
République tchèque = Tchéquie < Europe
Slovaquie < Europe
Estonie < Europe, Pays baltes
Lettonie < Europe, Pays baltes
Lituanie < Europe, Pays baltes
Ukraine < Europe
Russie < Europe, Asie
Turquie < Europe, Asie, Méditerranée
Géorgie < Asie
Arménie < Asie
Azerbaïdjan < Asie

Maroc < Afrique, Maghreb
Tunisie < Afrique, Maghreb, Méditerranée
Djerba < Tunisie
Algérie < Afrique, Maghreb, Méditerranée
Égypte < Afrique, Moyen-Orient, Méditerranée
Sénégal < Afrique
Cap-Vert < Afrique
Gambie < Afrique
Côte d'Ivoire < Afrique
Ghana < Afrique
Bénin < Afrique
Kenya < Afrique
Tanzanie < Afrique
Zanzibar < Tanzanie, Océan Indien
Ouganda < Afrique
Rwanda < Afrique
Éthiopie < Afrique
Afrique du Sud < Afrique
Namibie < Afrique
Botswana < Afrique
Zimbabwe < Afrique
Zambie < Afrique
Mozambique < Afrique
Madagascar < Afrique, Océan Indien
Maurice = Île Maurice < Afrique, Océan Indien
Seychelles < Afrique, Océan Indien
Comores < Afrique, Océan Indien

Jordanie < Asie, Moyen-Orient
Israël < Asie, Moyen-Orient, Méditerranée
Liban < Asie, Moyen-Orient, Méditerranée
Émirats arabes unis = Émirats | EAU < Asie, Moyen-Orient
Dubaï < Émirats arabes unis
Abu Dhabi < Émirats arabes unis
Oman = Sultanat d'Oman < Asie, Moyen-Orient
Qatar < Asie, Moyen-Orient
Arabie saoudite < Asie, Moyen-Orient
Bahreïn < Asie, Moyen-Orient
Iran < Asie, Moyen-Orient
Inde < Asie
Sri Lanka < Asie, Océan Indien
Maldives < Asie, Océan Indien
Népal < Asie
Bhoutan < Asie
Thaïlande < Asie
Phuket < Thaïlande
Vietnam = Viêt Nam < Asie
Cambodge < Asie
Laos < Asie
Birmanie = Myanmar < Asie
Malaisie < Asie
Singapour < Asie
Indonésie < Asie
Bali < Indonésie
Philippines < Asie
Chine < Asie
Hong Kong < Chine
Taïwan < Asie
Japon < Asie
Corée du Sud = Corée < Asie
Mongolie < Asie
Ouzbékistan < Asie
Kazakhstan < Asie
Kirghizistan < Asie

États-Unis = USA | États-Unis d'Amérique < Amérique du Nord
Canada < Amérique du Nord
Québec < Canada
Mexique < Amérique du Nord, Amérique latine
Cuba < Caraïbes
République dominicaine < Caraïbes
Jamaïque < Caraïbes
Bahamas < Caraïbes
Haïti < Caraïbes
Aruba < Caraïbes
Curaçao < Caraïbes
Porto Rico < Caraïbes
Barbade < Caraïbes
Sainte-Lucie < Caraïbes
Costa Rica < Amérique centrale
Panama < Amérique centrale
Guatemala < Amérique centrale
Belize < Amérique centrale
Honduras < Amérique centrale
Nicaragua < Amérique centrale
Salvador < Amérique centrale
Brésil < Amérique du Sud
Argentine < Amérique du Sud
Chili < Amérique du Sud
Pérou < Amérique du Sud
Bolivie < Amérique du Sud
Équateur < Amérique du Sud
Galápagos < Équateur
Colombie < Amérique du Sud
Venezuela < Amérique du Sud
Uruguay < Amérique du Sud
Paraguay < Amérique du Sud

Australie < Océanie
Nouvelle-Zélande < Océanie
Fidji < Océanie
`;

/** Forme comparable d'un terme : minuscules, sans accents, ponctuation réduite à des espaces. */
export function normalizeTerm(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    // Noms de colonnes en camelCase (export JSON) : « priceFrom » se lit « price from ».
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface PlaceEntry {
  canonical: string;
  parents: string[];
}

const PLACE_INDEX: Map<string, PlaceEntry> = (() => {
  const index = new Map<string, PlaceEntry>();
  for (const raw of PLACES.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const [namesPart, parentsPart] = line.split('<').map((s) => s.trim());
    const [name, synonymsPart] = namesPart.split('=').map((s) => s.trim());
    const canonical = normalizeTerm(name);
    const entry: PlaceEntry = {
      canonical,
      parents: parentsPart ? parentsPart.split(',').map((p) => normalizeTerm(p)) : [],
    };
    index.set(canonical, entry);
    for (const synonym of synonymsPart ? synonymsPart.split('|') : []) {
      const key = normalizeTerm(synonym);
      if (key && !index.has(key)) index.set(key, entry);
    }
  }
  return index;
})();

const PLACE_PREFIXES = /^(?:ile|iles|l ile|les iles|region|province|ville)\s+(?:de\s+|d\s+|des\s+|du\s+)?/;

function lookupPlace(term: string): PlaceEntry | undefined {
  return PLACE_INDEX.get(term) ?? PLACE_INDEX.get(term.replace(PLACE_PREFIXES, ''));
}

/** Lieu connu et tous ses ancêtres (pays, zones, continents), sous forme normalisée. */
function withAncestors(entry: PlaceEntry, into: Set<string>): void {
  if (into.has(entry.canonical)) return;
  into.add(entry.canonical);
  for (const parent of entry.parents) {
    const parentEntry = PLACE_INDEX.get(parent);
    if (parentEntry) withAncestors(parentEntry, into);
    else into.add(parent);
  }
}

/**
 * Termes de lieu d'une fiche, pour le filtrage : chaque niveau de la valeur
 * (« Maghreb > Maroc > Marrakech », « Finistère - Bénodet », « Vietnam (Hanoï,
 * Hué) »), plus le pays,
 * les zones et les continents des lieux reconnus.
 */
export function placeTerms(values: string[]): string[] {
  const terms = new Set<string>();
  for (const value of values) {
    for (const part of value.split(/\s*(?:>|\/|,|;|\(|\)|\s-\s)\s*/)) {
      const term = normalizeTerm(part);
      if (!term) continue;
      const entry = lookupPlace(term);
      if (entry) withAncestors(entry, terms);
      terms.add(term);
    }
  }
  return Array.from(terms);
}

/** Lieu demandé dans une question, ramené au nom de la table quand c'en est un synonyme. */
export function resolvePlace(value: string): string {
  const term = normalizeTerm(value);
  return lookupPlace(term)?.canonical ?? term;
}

/** Une valeur désigne-t-elle un lieu de la table (pays, île, zone, continent) dans l'un de ses niveaux ? */
export function isKnownPlace(value: string): boolean {
  return value.split(/\s*(?:>|\/|,|;|\s-\s)\s*/).some((part) => lookupPlace(normalizeTerm(part)) !== undefined);
}

const CONTINENTS = ['europe', 'afrique', 'asie', 'amerique', 'oceanie'];

/** Continents d'une valeur de lieu (« Turquie > Istanbul » : Europe et Asie), pour signaler une fiche à cheval (roadmap V2 P3.15). */
export function continentsOf(value: string): string[] {
  const terms = new Set(placeTerms([value]));
  return CONTINENTS.filter((c) => terms.has(c));
}

/** Le lieu demandé est-il un continent ? */
export function isContinent(value: string): boolean {
  return CONTINENTS.includes(resolvePlace(value));
}
