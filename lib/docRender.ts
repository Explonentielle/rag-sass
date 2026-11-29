import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import { Document, HeadingLevel, Packer, Paragraph, TextRun as DocxTextRun } from 'docx';
import { parseMarkdown, type TextRun } from '@/lib/markdownBlocks';

// Export des documents générés en PDF et en Word (docs/roadmap.md item 74).
// Serveur uniquement.

const PAGE = { width: 595.28, height: 841.89 }; // A4 en points
const MARGIN = 56;
const INK = rgb(0.13, 0.12, 0.11);
const MUTED = rgb(0.45, 0.43, 0.4);

// Les polices standard du PDF ne couvrent que l'alphabet latin étendu
// (WinAnsi) : la typographie française courante y est, le reste est remplacé.
const REPLACEMENTS: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '–': '-',
  '—': '-',
  '…': '...',
  ' ': ' ',
  ' ': ' ',
  ' ': ' ',
  '•': '-',
};

function makeSanitizer(font: PDFFont) {
  const cache = new Map<string, string>();
  return (text: string): string => {
    let out = '';
    for (const ch of text) {
      let safe = cache.get(ch);
      if (safe === undefined) {
        const candidate = REPLACEMENTS[ch] ?? ch;
        try {
          font.widthOfTextAtSize(candidate, 10);
          safe = candidate;
        } catch {
          safe = '?';
        }
        cache.set(ch, safe);
      }
      out += safe;
    }
    return out;
  };
}

interface Word {
  text: string;
  bold: boolean;
}

function runsToWords(runs: TextRun[]): Word[] {
  const words: Word[] = [];
  for (const run of runs) {
    for (const piece of run.text.split(/(\s+)/)) {
      if (piece && !/^\s+$/.test(piece)) words.push({ text: piece, bold: run.bold });
    }
  }
  return words;
}

export async function renderPdf(title: string, markdown: string, subtitle?: string): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator('Corpus.ai');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const clean = makeSanitizer(regular);

  let page = pdf.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - MARGIN;
  const maxWidth = PAGE.width - MARGIN * 2;

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN) {
      page = pdf.addPage([PAGE.width, PAGE.height]);
      y = PAGE.height - MARGIN;
    }
  };

  const drawWords = (words: Word[], size: number, indent: number, forceBold = false) => {
    const lineHeight = size * 1.45;
    const spaceWidth = regular.widthOfTextAtSize(' ', size);
    let line: { word: Word; width: number }[] = [];
    let lineWidth = 0;
    const available = maxWidth - indent;

    const flushLine = () => {
      if (!line.length) return;
      ensureSpace(lineHeight);
      let x = MARGIN + indent;
      for (const { word, width } of line) {
        page.drawText(clean(word.text), { x, y: y - size, size, font: word.bold || forceBold ? bold : regular, color: INK });
        x += width + spaceWidth;
      }
      y -= lineHeight;
      line = [];
      lineWidth = 0;
    };

    for (const word of words) {
      const font = word.bold || forceBold ? bold : regular;
      const width = font.widthOfTextAtSize(clean(word.text), size);
      if (line.length && lineWidth + spaceWidth + width > available) flushLine();
      line.push({ word, width });
      lineWidth += (line.length > 1 ? spaceWidth : 0) + width;
    }
    flushLine();
  };

  // En-tête : titre et sous-titre.
  drawWords(runsToWords([{ text: title, bold: true }]), 20, 0, true);
  if (subtitle) {
    ensureSpace(16);
    page.drawText(clean(subtitle), { x: MARGIN, y: y - 10, size: 10, font: regular, color: MUTED });
    y -= 16;
  }
  y -= 14;

  for (const block of parseMarkdown(markdown)) {
    if (block.type === 'heading') {
      const size = block.level === 1 ? 16 : block.level === 2 ? 13.5 : 12;
      y -= 8;
      ensureSpace(size * 2);
      drawWords(runsToWords(block.runs), size, 0, true);
      y -= 2;
    } else if (block.type === 'paragraph') {
      drawWords(runsToWords(block.runs), 10.5, 0);
      y -= 6;
    } else if (block.type === 'bullet') {
      const marker = block.ordered ? `${block.index}.` : '-';
      ensureSpace(16);
      page.drawText(marker, { x: MARGIN + 4, y: y - 10.5, size: 10.5, font: regular, color: INK });
      drawWords(runsToWords(block.runs), 10.5, 18);
      y -= 2;
    } else {
      ensureSpace(14);
      page.drawLine({
        start: { x: MARGIN, y: y - 6 },
        end: { x: PAGE.width - MARGIN, y: y - 6 },
        thickness: 0.5,
        color: MUTED,
      });
      y -= 14;
    }
  }

  // Pied de page numéroté.
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const label = `${i + 1} / ${pages.length}`;
    p.drawText(label, {
      x: PAGE.width - MARGIN - regular.widthOfTextAtSize(label, 8),
      y: MARGIN / 2,
      size: 8,
      font: regular,
      color: MUTED,
    });
  });

  return Buffer.from(await pdf.save());
}

function docxRuns(runs: TextRun[]): DocxTextRun[] {
  return runs.map((r) => new DocxTextRun({ text: r.text, bold: r.bold }));
}

export async function renderDocx(title: string, markdown: string, subtitle?: string): Promise<Buffer> {
  const children: Paragraph[] = [new Paragraph({ text: title, heading: HeadingLevel.TITLE })];
  if (subtitle) children.push(new Paragraph({ children: [new DocxTextRun({ text: subtitle, italics: true, color: '736E66' })] }));

  for (const block of parseMarkdown(markdown)) {
    if (block.type === 'heading') {
      const heading =
        block.level === 1 ? HeadingLevel.HEADING_1 : block.level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3;
      children.push(new Paragraph({ heading, children: docxRuns(block.runs) }));
    } else if (block.type === 'paragraph') {
      children.push(new Paragraph({ children: docxRuns(block.runs), spacing: { after: 120 } }));
    } else if (block.type === 'bullet') {
      children.push(
        block.ordered
          ? new Paragraph({ children: [new DocxTextRun(`${block.index}. `), ...docxRuns(block.runs)], indent: { left: 360 } })
          : new Paragraph({ children: docxRuns(block.runs), bullet: { level: 0 } })
      );
    } else {
      children.push(new Paragraph({ text: '', border: { bottom: { style: 'single', size: 6, color: 'BBBBBB', space: 1 } } }));
    }
  }

  const doc = new Document({ creator: 'Corpus.ai', title, sections: [{ children }] });
  return Buffer.from(await Packer.toBuffer(doc));
}

/** Nom de fichier sûr pour un export. */
export function exportFilename(title: string, format: 'pdf' | 'docx'): string {
  const base =
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9 _-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 80) || 'document';
  return `${base}.${format}`;
}
