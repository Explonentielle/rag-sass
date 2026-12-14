import { describe, it, expect, vi, beforeEach } from 'vitest';

// La reformulation reçoit la fin de la conversation pour comprendre une
// relance (« c'est à toi de le faire »), et rien de plus sans historique.

const create = vi.fn();
vi.mock('openai', () => ({
  default: class {
    responses = { create };
  },
}));

vi.mock('@/lib/logger', () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));

import { rewriteQuery } from '@/lib/ai/openai';

function userMessage(): string {
  return create.mock.calls[0][0].input as string;
}

beforeEach(() => {
  create.mockReset();
  create.mockResolvedValue({
    output_text: JSON.stringify({ semanticQuery: 's', keywordQuery: 'k', isSmallTalk: false }),
    usage: null,
  });
  process.env.OPENAI_API_KEY = 'test';
});

describe('rewriteQuery', () => {
  it('sends the question alone when there is no history', async () => {
    await rewriteQuery('Combien de jours de maladie ?');
    expect(userMessage()).toBe('Combien de jours de maladie ?');
  });

  it('adds the last turns so a follow-up can be resolved', async () => {
    await rewriteQuery("c'est à toi de le faire", [
      { role: 'user', content: 'Combien de jours de maladie depuis mon embauche ?' },
      { role: 'assistant', content: 'Je ne vois que quelques bulletins.' },
    ]);
    const sent = userMessage();
    expect(sent).toContain('Utilisateur : Combien de jours de maladie depuis mon embauche ?');
    expect(sent).toContain("Dernier message à reformuler :\nc'est à toi de le faire");
  });
});

describe('rewriteQuery agentIntent', () => {
  it('keeps a known request type and falls back to aucun otherwise', async () => {
    create.mockResolvedValueOnce({
      output_text: JSON.stringify({ semanticQuery: 's', keywordQuery: 'k', isSmallTalk: false, agentIntent: 'comparaison' }),
      usage: null,
    });
    expect((await rewriteQuery('Compare juin 2024 et novembre 2026')).agentIntent).toBe('comparaison');
    create.mockResolvedValueOnce({
      output_text: JSON.stringify({ semanticQuery: 's', keywordQuery: 'k', isSmallTalk: false, agentIntent: 'autre' }),
      usage: null,
    });
    expect((await rewriteQuery('Bonjour')).agentIntent).toBe('aucun');
  });
});

// Critères de sélection (roadmap V2 P3.1 bis) : seulement pour un corpus dont
// les champs du catalogue sont réglés, construits sur ces champs.
describe('rewriteQuery criteria', () => {
  const fields = [
    { key: 'destination', label: 'Destination', type: 'lieu' as const, unit: null, columns: [], examples: [] },
    { key: 'formule', label: 'Formule', type: 'liste' as const, unit: null, columns: [], examples: ['Tout compris', 'Demi-pension'], hints: '« être libre » : exclure Tout compris' },
    { key: 'prix', label: 'Prix', type: 'prix' as const, unit: null, columns: [], examples: [] },
  ];
  const request = () => create.mock.calls[0][0] as { instructions: string; text: { format: { schema: { properties: Record<string, unknown>; required: string[] } } } };

  it('asks for no criteria in a corpus without fields', async () => {
    const result = await rewriteQuery('Comment annuler ?');
    expect(request().text.format.schema.properties).not.toHaveProperty('criteria');
    expect(request().instructions).not.toContain('criteria');
    expect(result.criteria).toBeUndefined();
  });

  it('describes the fields of the corpus and reads filters and sort on them', async () => {
    create.mockResolvedValueOnce({
      output_text: JSON.stringify({
        semanticQuery: 's',
        keywordQuery: 'k',
        isSmallTalk: false,
        agentIntent: 'aucun',
        criteria: {
          filters: [
            { field: 'destination', values: ['Maroc'], min: null, max: null },
            { field: 'prix', values: [], min: null, max: 800 },
          ],
          sort: { field: 'prix', order: 'asc' },
        },
      }),
      usage: null,
    });
    const result = await rewriteQuery('Le moins cher au Maroc, moins de 800 € ?', [], fields);

    expect(request().text.format.schema.required).toContain('criteria');
    expect(request().instructions).toContain(
      'formule « Formule » (texte, values ; valeurs du catalogue : Tout compris | Demi-pension ; mots courants : « être libre » : exclure Tout compris)'
    );
    // Vérification du 2026-12-14 : « plako ba 13 hydrofug » devenait une épaisseur de 13 mm.
    expect(request().instructions).toContain("Un nombre qui fait partie d'un nom, d'un modèle ou d'une référence");
    expect(result.criteria).toEqual({
      filters: [
        { field: 'destination', values: ['Maroc'], min: null, max: null },
        { field: 'prix', values: [], min: null, max: 800 },
      ],
      sort: { field: 'prix', order: 'asc' },
    });
  });
});
