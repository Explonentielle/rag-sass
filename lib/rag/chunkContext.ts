// En-tête de contexte répété en tête de chaque segment indexé (docs/roadmap.md
// item 105) : un segment du milieu d'un document (« Jour 3 : baie d'Halong »)
// ne dit pas de quel document il vient. Le titre, et les lignes « Clé :
// valeur » qui ouvrent le document (prix, durée, lien d'une fiche produit),
// le rendent trouvable et citable seul.

export const CONTEXT_PREFIX = 'Document : ';
const MAX_META_LINES = 12;
// Fiche résumée et critères : toutes les lignes d'en-tête d'un produit, dans la limite de la fiche résumée.
export const MAX_CARD_LINES = 30;
const MAX_CARD_CHARS = 1500;
const MAX_HEADER_CHARS = 600;
const META_LINE = /^[-*•]?\s*[\p{L}][^:\n]{0,40}\s?:\s?\S.{0,300}$/u;

/** Titre lisible d'un document : son nom sans l'extension ; une adresse reste entière. */
export function documentTitle(filename: string): string {
  if (/^https?:\/\//i.test(filename)) return filename;
  return filename.replace(/\.[a-z0-9]{1,5}$/i, '').trim() || filename;
}

/** Lignes « Clé : valeur » qui suivent le titre au début du document. */
export function leadingMetaLines(text: string, title: string, maxLines = MAX_META_LINES): string[] {
  const lines = text.split('\n').map((l) => l.trim());
  let i = 0;
  while (i < lines.length && lines[i] === '') i++;
  const first = lines[i]?.replace(/^#+\s*/, '');
  if (first && (lines[i].startsWith('#') || first === title)) i++;
  const meta: string[] = [];
  for (; i < lines.length && meta.length < maxLines; i++) {
    if (lines[i] === '') {
      if (meta.length > 0) break;
      continue;
    }
    if (!META_LINE.test(lines[i])) break;
    meta.push(lines[i]);
  }
  return meta;
}

/** En-tête d'un document, calculé sur son premier segment (là où se trouvent titre et métadonnées). */
export function contextHeader(filename: string, firstChunk: string): string {
  const title = documentTitle(filename);
  let header = `${CONTEXT_PREFIX}${title}`;
  for (const line of leadingMetaLines(firstChunk, title)) {
    if (header.length + line.length + 1 > MAX_HEADER_CHARS) break;
    header += `\n${line}`;
  }
  return header;
}

/** Le segment sans son en-tête de contexte (segment indexé avant l'en-tête : rendu tel quel). */
export function chunkBody(content: string): string {
  if (!content.startsWith(CONTEXT_PREFIX)) return content;
  const end = content.indexOf('\n\n');
  return end === -1 ? content : content.slice(end + 2);
}

/** Fiche résumée d'un document : titre et toutes ses lignes « Clé : valeur », lues dans son premier segment. */
export function documentCard(filename: string, firstChunk: string): string {
  const title = documentTitle(filename);
  let card = `${CONTEXT_PREFIX}${title}`;
  for (const line of leadingMetaLines(chunkBody(firstChunk), title, MAX_CARD_LINES)) {
    if (card.length + line.length + 1 > MAX_CARD_CHARS) break;
    card += `\n${line}`;
  }
  return card;
}

export function withContext(header: string, chunk: string): string {
  return `${header}\n\n${chunk}`;
}

/** Retire l'en-tête de contexte des segments, pour recoller le texte d'origine. */
export function stripContextHeader(chunks: string[]): string[] {
  if (chunks.length === 0 || !chunks.every((c) => c.startsWith(CONTEXT_PREFIX) && c.includes('\n\n'))) return chunks;
  return chunks.map((c) => c.slice(c.indexOf('\n\n') + 2));
}
