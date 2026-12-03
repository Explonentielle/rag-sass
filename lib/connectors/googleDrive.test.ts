import { describe, it, expect } from 'vitest';
import { planDriveFetch } from '@/lib/connectors/googleDrive';

describe('planDriveFetch', () => {
  it('exports Google Docs, Sheets and Slides to readable formats', () => {
    expect(planDriveFetch({ name: 'Procédures', mimeType: 'application/vnd.google-apps.document' })).toMatchObject({
      kind: 'export',
      filename: 'Procédures.docx',
      fileType: 'docx',
    });
    expect(planDriveFetch({ name: 'Tarifs', mimeType: 'application/vnd.google-apps.spreadsheet' })).toMatchObject({
      kind: 'export',
      filename: 'Tarifs.xlsx',
    });
    expect(planDriveFetch({ name: 'Offre', mimeType: 'application/vnd.google-apps.presentation' })).toMatchObject({
      kind: 'export',
      filename: 'Offre.pdf',
    });
  });

  it('downloads regular files whose format is supported', () => {
    expect(planDriveFetch({ name: 'contrat.pdf', mimeType: 'application/pdf' })).toEqual({
      kind: 'download',
      filename: 'contrat.pdf',
      fileType: 'pdf',
    });
  });

  it('refuses folders, other Google types, unknown formats and audio', () => {
    expect(planDriveFetch({ name: 'Dossier', mimeType: 'application/vnd.google-apps.folder' }).kind).toBe('unsupported');
    expect(planDriveFetch({ name: 'Sondage', mimeType: 'application/vnd.google-apps.form' }).kind).toBe('unsupported');
    expect(planDriveFetch({ name: 'archive.zip', mimeType: 'application/zip' }).kind).toBe('unsupported');
    expect(planDriveFetch({ name: 'reunion.mp3', mimeType: 'audio/mpeg' }).kind).toBe('unsupported');
  });
});
