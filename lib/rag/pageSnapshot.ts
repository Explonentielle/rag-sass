// Page web gardée comme original (roadmap V2 P3.28) : sans scripts, styles, dessins ni images intégrées, qui font
// l'essentiel du poids et ne servent ni à relire le texte ni à répondre. Les données produit JSON-LD restent.

const REMOVED: [RegExp, string][] = [
  [/<!--[\s\S]*?-->/g, ''],
  [/<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script\s*>/gi, ''],
  [/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, ''],
  [/<svg\b[^>]*>[\s\S]*?<\/svg\s*>/gi, ''],
  [/<link\b[^>]*>/gi, ''],
  [/\s(?:style|on[a-z]+|srcset|sizes|class)\s*=\s*(?:"[^"]*"|'[^']*')/gi, ''],
  [/(=\s*)(["'])data:[^"']*\2/gi, '$1$2$2'],
  [/[ \t]+/g, ' '],
  [/\s*\n\s*/g, '\n'],
];

export function lightenPageHtml(html: string): string {
  return REMOVED.reduce((text, [pattern, by]) => text.replace(pattern, by), html).trim();
}
