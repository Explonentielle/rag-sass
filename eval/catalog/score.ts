import { numbersIn } from './numbers';

export interface Expected {
  /** Tous ces textes doivent figurer dans la réponse. */
  all?: string[];
  /** Pour chaque groupe, au moins un de ses textes. */
  any?: string[][];
  /** Aucun de ces textes. */
  none?: string[];
  /** Tous ces nombres, quelle que soit leur écriture (« 1 190 € », « 1190 »). */
  numbers?: number[];
  /** Aucun de ces nombres. */
  no_numbers?: number[];
}

/** Forme comparable : minuscules, sans accents, espaces insécables et répétés réduits. */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ');
}

/** Écarts entre une réponse et ce qui est attendu ; vide quand la réponse est juste. */
export function failuresOf(answer: string, q: Expected): string[] {
  const text = normalize(answer);
  const numbers = numbersIn(answer);
  const has = (part: string) => text.includes(normalize(part));
  return [
    ...(q.all ?? []).filter((e) => !has(e)).map((e) => `manque « ${e} »`),
    ...(q.any ?? []).filter((group) => !group.some(has)).map((group) => `aucun de « ${group.join(' | ')} »`),
    ...(q.none ?? []).filter(has).map((e) => `contient « ${e} »`),
    ...(q.numbers ?? []).filter((n) => !numbers.has(n)).map((n) => `manque le nombre ${n}`),
    ...(q.no_numbers ?? []).filter((n) => numbers.has(n)).map((n) => `contient le nombre ${n}`),
  ];
}

export function printScores(results: { ok: boolean; dataset: string; category: string }[]) {
  for (const key of ['dataset', 'category'] as const) {
    console.log(key === 'dataset' ? '\nPar jeu' : '\nPar famille');
    for (const name of [...new Set(results.map((r) => r[key]))].sort()) {
      const group = results.filter((r) => r[key] === name);
      console.log(`  ${name} : ${group.filter((r) => r.ok).length}/${group.length}`);
    }
  }
}
