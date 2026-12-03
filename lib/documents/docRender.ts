import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun as DocxTextRun,
  WidthType,
} from 'docx';
import { parseMarkdown, type TextRun } from '@/lib/documents/markdownBlocks';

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

  // Tableau (item 86) : colonnes au prorata de leur contenu, texte renvoyé à
  // la ligne dans la cellule, en-tête grisé répété en haut de chaque page.
  const drawTable = (header: TextRun[][], rows: TextRun[][][]) => {
    const size = 9.5;
    const lineHeight = size * 1.35;
    const pad = 4;
    const cellText = (cell: TextRun[]) => clean(cell.map((r) => r.text).join(''));
    const columns = header.length;
    const natural = Array.from({ length: columns }, (_, c) =>
      Math.max(
        40,
        ...[header, ...rows].map((row) => {
          const isHeader = row === header;
          return (isHeader ? bold : regular).widthOfTextAtSize(cellText(row[c] ?? []), size) + pad * 2;
        })
      )
    );
    const total = natural.reduce((a, b) => a + b, 0);
    const widths = total <= maxWidth ? natural : natural.map((w) => (w / total) * maxWidth);

    const wrap = (text: string, font: PDFFont, width: number): string[] => {
      const available = width - pad * 2;
      const lines: string[] = [];
      let current = '';
      for (const word of text.split(/\s+/).filter(Boolean)) {
        const candidate = current ? `${current} ${word}` : word;
        if (current && font.widthOfTextAtSize(candidate, size) > available) {
          lines.push(current);
          current = word;
        } else {
          current = candidate;
        }
      }
      return lines.length || current ? [...lines, current] : [''];
    };

    const drawRow = (row: TextRun[][], isHeader: boolean) => {
      const font = isHeader ? bold : regular;
      const cells = widths.map((w, c) => wrap(cellText(row[c] ?? []), font, w));
      const height = Math.max(...cells.map((l) => l.length)) * lineHeight + pad * 2;
      if (y - height < MARGIN) {
        page = pdf.addPage([PAGE.width, PAGE.height]);
        y = PAGE.height - MARGIN;
        if (!isHeader) drawRow(header, true);
      }
      let x = MARGIN;
      cells.forEach((lines, c) => {
        page.drawRectangle({
          x,
          y: y - height,
          width: widths[c],
          height,
          borderColor: MUTED,
          borderWidth: 0.5,
          ...(isHeader ? { color: rgb(0.93, 0.92, 0.9) } : {}),
        });
        lines.forEach((text, i) => {
          page.drawText(text, { x: x + pad, y: y - pad - size - i * lineHeight + 1.5, size, font, color: INK });
        });
        x += widths[c];
      });
      y -= height;
    };

    ensureSpace(lineHeight * 3);
    drawRow(header, true);
    rows.forEach((row) => drawRow(row, false));
    y -= 10;
  };

  for (const block of parseMarkdown(markdown, { tables: true })) {
    if (block.type === 'table') {
      drawTable(block.header, block.rows);
    } else if (block.type === 'heading') {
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

function docxTable(header: TextRun[][], rows: TextRun[][][]): Table {
  const row = (cells: TextRun[][], isHeader: boolean) =>
    new TableRow({
      tableHeader: isHeader,
      children: cells.map(
        (cell) =>
          new TableCell({
            children: [
              new Paragraph({
                children: cell.map((r) => new DocxTextRun({ text: r.text, bold: r.bold || isHeader, size: 19 })),
              }),
            ],
            ...(isHeader ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'EDEBE6' } } : {}),
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
          })
      ),
    });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [row(header, true), ...rows.map((r) => row(r, false))],
  });
}

export async function renderDocx(title: string, markdown: string, subtitle?: string): Promise<Buffer> {
  const children: (Paragraph | Table)[] = [new Paragraph({ text: title, heading: HeadingLevel.TITLE })];
  if (subtitle) children.push(new Paragraph({ children: [new DocxTextRun({ text: subtitle, italics: true, color: '736E66' })] }));

  for (const block of parseMarkdown(markdown, { tables: true })) {
    if (block.type === 'table') {
      children.push(docxTable(block.header, block.rows), new Paragraph({ text: '' }));
    } else if (block.type === 'heading') {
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
