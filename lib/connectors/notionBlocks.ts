import { parseMarkdown, tableToLines, type TextRun } from '@/lib/documents/markdownBlocks';

// Conversion d'un document généré (Markdown simple) en blocs Notion
// (docs/roadmap.md item 83). Pure, sûre côté navigateur.

const MAX_TEXT = 2000;

interface RichText {
  type: 'text';
  text: { content: string };
  annotations?: { bold: boolean };
}

export type NotionBlock = { object: 'block'; type: string } & Record<string, unknown>;

/** Segments de texte Notion, découpés à 2 000 caractères (limite de l'API). */
export function toRichText(runs: TextRun[]): RichText[] {
  const out: RichText[] = [];
  for (const run of runs) {
    for (let i = 0; i < run.text.length; i += MAX_TEXT) {
      const content = run.text.slice(i, i + MAX_TEXT);
      out.push({ type: 'text', text: { content }, ...(run.bold ? { annotations: { bold: true } } : {}) });
    }
  }
  return out;
}

function block(type: string, runs: TextRun[]): NotionBlock {
  return { object: 'block', type, [type]: { rich_text: toRichText(runs) } };
}

export function markdownToNotionBlocks(markdown: string): NotionBlock[] {
  const blocks: NotionBlock[] = [];
  for (const b of parseMarkdown(markdown)) {
    if (b.type === 'rule') blocks.push({ object: 'block', type: 'divider', divider: {} });
    else if (b.type === 'heading') blocks.push(block(`heading_${b.level}`, b.runs));
    else if (b.type === 'bullet') blocks.push(block(b.ordered ? 'numbered_list_item' : 'bulleted_list_item', b.runs));
    else if (b.type === 'table') tableToLines(b).forEach((line) => blocks.push(block('paragraph', [{ text: line, bold: false }])));
    else if (b.runs.some((r) => r.text.trim())) blocks.push(block('paragraph', b.runs));
  }
  return blocks;
}
