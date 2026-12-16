import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const { sendEmail } = await import('@/lib/email');
const { createLeadQualificationTool } = await import('@/lib/agent/agenticTools');

beforeEach(() => {
  vi.mocked(sendEmail).mockClear();
});

describe('score_and_route_lead', () => {
  // Démo voyage, 2026-12-15 : un lead chaud arrivait par mail avec « Coordonnées : (aucune) ».
  it('refuses a hot lead without any contact and asks to request it first', async () => {
    const notify = vi.fn();
    const tool = createLeadQualificationTool('owner@example.com', ['On veut réserver vite.'], {}, notify);

    const result = await tool.execute({ lead_score: 'chaud', summary: 'Japon à deux', contact: '' });

    expect(result).toContain('demande-lui');
    expect(sendEmail).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('sends a hot lead once contact details are given, or noted as refused', async () => {
    const tool = createLeadQualificationTool('owner@example.com', ['Mon email : marie@example.com'], {});

    await tool.execute({ lead_score: 'chaud', summary: 'Japon à deux', contact: 'marie@example.com' });
    await tool.execute({ lead_score: 'chaud', summary: 'Japon à deux', contact: 'demandées, non données' });

    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it('still sends a lukewarm lead without contact details', async () => {
    const tool = createLeadQualificationTool('owner@example.com', ['Combien pour Majorque ?'], {});

    await tool.execute({ lead_score: 'tiede', summary: 'Majorque', contact: '' });

    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ subject: 'Lead qualifié (Tiède) sur votre widget Corpus.ai' }));
  });
});
