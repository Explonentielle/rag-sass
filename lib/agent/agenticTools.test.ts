import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const { sendEmail } = await import('@/lib/email');
const { createLeadQualificationTool, buildLeadQualificationPromptNote } = await import('@/lib/agent/agenticTools');

beforeEach(() => {
  vi.mocked(sendEmail).mockClear();
});

describe('buildLeadQualificationPromptNote', () => {
  // J6, 2026-12-23 : l'email donné partait en demande de rappel (notify_bot_owner, avec confirmation) au lieu d'un lead qualifié.
  it('offers to be contacted once, never again after having asked (P6.33)', () => {
    expect(buildLeadQualificationPromptNote(null, null)).toContain('recontacte avec ce récapitulatif');
    expect(buildLeadQualificationPromptNote(null, null, true)).not.toContain('recontacte avec ce récapitulatif');
  });

  it('routes contact details given for a qualified project through score_and_route_lead, without confirmation', () => {
    const note = buildLeadQualificationPromptNote(null, null);

    expect(note).toContain('utilise score_and_route_lead dans CE tour');
    expect(note).toContain('prime sur la procédure en trois étapes de notify_bot_owner');
  });
});

describe('score_and_route_lead', () => {
  // Démo voyage, 2026-12-15 : un lead chaud arrivait par mail avec « Coordonnées : (aucune) ».
  it('refuses a hot lead without any contact and asks to request it first', async () => {
    const notify = vi.fn();
    const tool = createLeadQualificationTool('owner@example.com', ['On veut réserver vite.'], [], {}, notify);

    const result = await tool.execute({ lead_score: 'chaud', summary: 'Japon à deux', contact: '' });

    expect(result).toContain('demande-lui');
    expect(sendEmail).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('sends a hot lead once contact details are given', async () => {
    const tool = createLeadQualificationTool('owner@example.com', ['Mon email : marie@example.com'], [], {});

    await tool.execute({ lead_score: 'chaud', summary: 'Japon à deux', contact: 'marie@example.com' });

    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  // H26, 2026-12-21 : le mail partait avec « demandées, non données » et l'email donné ensuite était perdu.
  it('holds a hot lead without contact details once the bot has asked, without any email or webhook', async () => {
    const notify = vi.fn();
    const pending = vi.fn(async () => {});
    const tool = createLeadQualificationTool(
      'owner@example.com',
      ['On veut réserver vite.', 'On prend la première.'],
      ['Très bien ! Comment puis-je vous recontacter, par email ou téléphone ?'],
      {},
      notify,
      pending
    );

    const result = await tool.execute({ lead_score: 'chaud', summary: 'Japon à deux', contact: 'demandées, non données' });

    expect(result).toContain('en attente');
    expect(pending).toHaveBeenCalledWith('Japon à deux', 'chaud');
    expect(sendEmail).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  // H26, démo voyage 2026-12-16 : « demandées, non données » sans question du bot, l'email donné ensuite n'a jamais été transmis.
  it('refuses a hot lead noted as refused when the bot never asked for contact details', async () => {
    const tool = createLeadQualificationTool(
      'owner@example.com',
      ['On veut réserver vite, budget 6 000 €.'],
      ['Voici trois circuits au Japon dans votre budget. Lequel vous tente ?'],
      {}
    );

    const result = await tool.execute({ lead_score: 'chaud', summary: 'Japon à deux', contact: 'demandées, non données' });

    expect(result).toContain('demande-lui');
    expect(sendEmail).not.toHaveBeenCalled();
  });

  // P6.35 : sans adresse de notification, l'outil n'était pas proposé et le prospect était perdu.
  it('records a lead without any email when the owner has no notification address', async () => {
    const notify = vi.fn(async () => {});
    const tool = createLeadQualificationTool(null, ['marie@example.com'], [], {}, notify);

    const result = await tool.execute({ lead_score: 'tiede', summary: 'Japon à deux', contact: 'marie@example.com' });

    expect(result).toContain('enregistrée');
    expect(notify).toHaveBeenCalledWith('lead.qualified', { score: 'tiede', summary: 'Japon à deux', contact: 'marie@example.com' });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  // P6.33, décision du fondateur du 2026-12-25 : un mail sans coordonnées ne sert à rien.
  it('keeps a lukewarm or cold lead without contact details in the list, without any email or webhook', async () => {
    const notify = vi.fn();
    const pending = vi.fn(async () => {});
    const tool = createLeadQualificationTool('owner@example.com', ['Combien pour Majorque ?'], [], {}, notify, pending);

    expect(await tool.execute({ lead_score: 'tiede', summary: 'Majorque', contact: '' })).toContain('recontacté');
    expect(await tool.execute({ lead_score: 'froid', summary: 'Curieux', contact: '' })).toContain('sans demander de coordonnées');

    expect(pending.mock.calls).toEqual([['Majorque', 'tiede'], ['Curieux', 'froid']]);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('sends a lukewarm lead that left contact details', async () => {
    const tool = createLeadQualificationTool('owner@example.com', ['marie@example.com'], [], {});
    await tool.execute({ lead_score: 'tiede', summary: 'Majorque', contact: 'marie@example.com' });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ subject: 'Prospect qualifié (Tiède) sur votre widget Corpus.ai' }));
  });
});
