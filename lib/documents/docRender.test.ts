import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { exportFilename, renderDocx, renderPdf } from '@/lib/documents/docRender';

const SAMPLE = `# Compte rendu\n\nRéunion du **lundi** : budget validé à 12 000 €, « priorité » au devis.\n\n- Relancer le fournisseur\n- Préparer l’offre…\n1. Envoyer\n\n---\n\nFin 🚀`;

describe('renderPdf', () => {
  it('produces a PDF even with characters the standard fonts cannot encode', async () => {
    const buffer = await renderPdf('Compte rendu – équipe', SAMPLE, 'Généré le 29/11/2026');
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(800);
  });

  it('paginates long content', async () => {
    const long = Array.from({ length: 200 }, (_, i) => `- Ligne numéro ${i} avec un peu de texte`).join('\n');
    const buffer = await renderPdf('Long', long);
    const pdf = await PDFDocument.load(buffer);
    expect(pdf.getPageCount()).toBeGreaterThan(1);
  });
});

describe('renderDocx', () => {
  it('produces a Word file (zip container)', async () => {
    const buffer = await renderDocx('Compte rendu', SAMPLE);
    expect(buffer.subarray(0, 2).toString()).toBe('PK');
  });
});

describe('exportFilename', () => {
  it('strips accents and unsafe characters', () => {
    expect(exportFilename('Compte rendu : réunion du 29/11', 'pdf')).toBe('Compte-rendu-reunion-du-2911.pdf');
    expect(exportFilename('???', 'docx')).toBe('document.docx');
  });
});
