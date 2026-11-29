// Découpage d'un texte Markdown simple en blocs, pour l'export PDF et Word
// des documents générés (docs/roadmap.md item 74). Couvre ce que le modèle
// produit en pratique : titres, paragraphes, listes à puces ou numérotées,
// gras. Le reste de la syntaxe est retiré plutôt qu'affiché brut. Sûr côté
// navigateur.

export interface TextRun {
  text: string;
  bold: boolean;
}

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; runs: TextRun[] }
  | { type: 'paragraph'; runs: TextRun[] }
  | { type: 'bullet'; ordered: boolean; index: number; runs: TextRun[] }
  | { type: 'rule' };

/** Retire la syntaxe en ligne non gérée : liens, code, italique. */
function cleanInline(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1$2')
    .replace(/(^|\W)_([^_\n]+)_(?=\W|$)/g, '$1$2');
}

/** Découpe une ligne en segments, en gras entre doubles astérisques. */
export function parseInline(text: string): TextRun[] {
  const runs: TextRun[] = [];
  const parts = cleanInline(text).split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      runs.push({ text: part.slice(2, -2), bold: true });
    } else {
      runs.push({ text: part.replace(/\*\*/g, ''), bold: false });
    }
  }
  return runs.length ? runs : [{ text: '', bold: false }];
}

export function parseMarkdown(markdown: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];

  const flush = () => {
    if (paragraph.length) {
      blocks.push({ type: 'paragraph', runs: parseInline(paragraph.join(' ')) });
      paragraph = [];
    }
  };

  for (const rawLine of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      const level = Math.min(heading[1].length, 3) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, runs: parseInline(heading[2]) });
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flush();
      blocks.push({ type: 'rule' });
      continue;
    }
    const bullet = /^[-*+]\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(line);
    if (bullet) {
      flush();
      blocks.push({ type: 'bullet', ordered: false, index: 0, runs: parseInline(bullet[1]) });
      continue;
    }
    const ordered = /^(\d+)[.)]\s+(.*)$/.exec(line);
    if (ordered) {
      flush();
      blocks.push({ type: 'bullet', ordered: true, index: Number(ordered[1]), runs: parseInline(ordered[2]) });
      continue;
    }
    // Ligne de tableau : cellules séparées par des tirets cadratins.
    if (/^\|.*\|$/.test(line)) {
      flush();
      if (/^\|[\s:|-]+\|$/.test(line)) continue;
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      blocks.push({ type: 'paragraph', runs: parseInline(cells.join(' — ')) });
      continue;
    }
    paragraph.push(line.replace(/^>\s?/, ''));
  }
  flush();
  return blocks;
}

/** Texte brut d'un document, pour l'indexer dans la mémoire d'un corpus. */
export function markdownToPlainText(markdown: string): string {
  return parseMarkdown(markdown)
    .map((b) => {
      if (b.type === 'rule') return '';
      const text = b.runs.map((r) => r.text).join('');
      if (b.type === 'bullet') return b.ordered ? `${b.index}. ${text}` : `- ${text}`;
      return text;
    })
    .join('\n');
}
