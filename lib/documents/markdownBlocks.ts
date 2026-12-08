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
  | { type: 'rule' }
  /** Seulement avec l'option tables (exports PDF et Word, item 86). */
  | { type: 'table'; header: TextRun[][]; rows: TextRun[][][] };

/** Cellules d'une ligne de tableau « | a | b | », null si ce n'en est pas une. */
export function tableCells(line: string): string[] | null {
  const trimmed = line.trim();
  if (trimmed.length < 2 || !/^\|.*\|$/.test(trimmed)) return null;
  return trimmed
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
}

/** Ligne de séparation sous l'en-tête d'un tableau : « |---|:---:| ». */
export function isTableSeparator(line: string): boolean {
  return /^\|[\s:|-]+\|$/.test(line.trim()) && line.includes('-');
}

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

export function parseMarkdown(markdown: string, options: { tables?: boolean } = {}): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  // Tableau en cours (option tables) : lignes de cellules, la première étant l'en-tête.
  let table: string[][] | null = null;

  const flushTable = () => {
    if (table && table.length) {
      const width = Math.max(...table.map((r) => r.length));
      const pad = (r: string[]) => Array.from({ length: width }, (_, i) => parseInline(r[i] ?? ''));
      blocks.push({ type: 'table', header: pad(table[0]), rows: table.slice(1).map(pad) });
    }
    table = null;
  };

  const flush = () => {
    if (paragraph.length) {
      blocks.push({ type: 'paragraph', runs: parseInline(paragraph.join(' ')) });
      paragraph = [];
    }
  };

  for (const rawLine of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (options.tables) {
      const cells = tableCells(line);
      if (cells) {
        flush();
        if (!isTableSeparator(line)) (table ??= []).push(cells);
        continue;
      }
      flushTable();
    }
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
  flushTable();
  return blocks;
}

export type ChatSegment = { type: 'text'; text: string } | { type: 'table'; header: string[]; rows: string[][] };

/**
 * Découpe une réponse du chat en passages Markdown et tableaux (item 86) : le
 * rendu Markdown du chat ne connaît pas les tableaux, qui s'affichaient en
 * une ligne de « | ». Un tableau = une ligne de cellules suivie d'une ligne
 * de séparation, puis ses lignes ; sinon les lignes restent du texte.
 */
export function splitChatTables(content: string): ChatSegment[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const segments: ChatSegment[] = [];
  let text: string[] = [];
  const flushText = () => {
    if (text.join('').trim()) segments.push({ type: 'text', text: text.join('\n') });
    text = [];
  };
  let i = 0;
  while (i < lines.length) {
    const header = tableCells(lines[i]);
    if (header && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      flushText();
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const cells = tableCells(lines[i]);
        if (!cells) break;
        rows.push(header.map((_, c) => cells[c] ?? ''));
        i++;
      }
      segments.push({ type: 'table', header, rows });
      continue;
    }
    text.push(lines[i]);
    i++;
  }
  flushText();
  return segments;
}

/** Un tableau en lignes « cellule — cellule », comme sans l'option tables. */
export function tableToLines(table: { header: TextRun[][]; rows: TextRun[][][] }): string[] {
  return [table.header, ...table.rows].map((row) =>
    row
      .map((cell) => cell.map((r) => r.text).join(''))
      .filter(Boolean)
      .join(' — ')
  );
}

/** Texte brut d'un document, pour l'indexer dans la mémoire d'un corpus. */
export function markdownToPlainText(markdown: string, options: { keepHeadings?: boolean } = {}): string {
  return parseMarkdown(markdown)
    .map((b) => {
      if (b.type === 'rule') return '';
      if (b.type === 'table') return tableToLines(b).join('\n');
      const text = b.runs.map((r) => r.text).join('');
      if (b.type === 'bullet') return b.ordered ? `${b.index}. ${text}` : `- ${text}`;
      // Pour l'indexation : le découpeur coupe aux intertitres « # » (lib/rag/chunking.ts).
      if (b.type === 'heading' && options.keepHeadings) return `${'#'.repeat(b.level)} ${text}`;
      return text;
    })
    .join('\n');
}
