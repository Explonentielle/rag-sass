// Nombres présents dans une réponse, quelle que soit leur écriture : « 1 190 € »,
// « 1190 », « 1,190.00 », « trois ». Une écriture ambiguë compte dans toutes ses lectures.
const WORDS: Record<string, number> = {
  deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30,
};

export function numbersIn(text: string): Set<number> {
  const clean = text.replace(/[\u00a0\u202f\u2009]/g, ' ').toLowerCase();
  const found = new Set<number>();
  for (const [token] of clean.matchAll(/\d+(?:[.,]\d+)*/g)) {
    if (/^\d+(?:[.,]\d+)?$/.test(token)) found.add(Number(token.replace(',', '.')));
    if (/^\d{1,3}(?:[.,]\d{3})+$/.test(token)) found.add(Number(token.replace(/[.,]/g, '')));
    const mixed = token.match(/^(\d{1,3}(?:[.,]\d{3})+)[.,](\d{1,2})$/);
    if (mixed) found.add(Number(`${mixed[1].replace(/[.,]/g, '')}.${mixed[2]}`));
  }
  for (const [token] of clean.matchAll(/(?<![\d.,])\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?(?!\d)/g)) {
    found.add(Number(token.replace(/ /g, '').replace(',', '.')));
  }
  for (const word of clean.split(/[^\p{L}]+/u)) if (word in WORDS) found.add(WORDS[word]);
  return found;
}
