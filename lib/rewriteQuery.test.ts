import { describe, it, expect, vi, beforeEach } from 'vitest';

// La reformulation reçoit la fin de la conversation pour comprendre une
// relance (« c'est à toi de le faire »), et rien de plus sans historique.

const create = vi.fn();
vi.mock('openai', () => ({
  default: class {
    chat = { completions: { create } };
  },
}));

vi.mock('@/lib/logger', () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));

import { rewriteQuery } from '@/lib/openai';

function userMessage(): string {
  const messages = create.mock.calls[0][0].messages as { role: string; content: string }[];
  return messages.find((m) => m.role === 'user')!.content;
}

beforeEach(() => {
  create.mockReset();
  create.mockResolvedValue({
    choices: [{ message: { content: JSON.stringify({ semanticQuery: 's', keywordQuery: 'k', isSmallTalk: false }) } }],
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
      choices: [{ message: { content: JSON.stringify({ semanticQuery: 's', keywordQuery: 'k', isSmallTalk: false, agentIntent: 'comparaison' }) } }],
      usage: null,
    });
    expect((await rewriteQuery('Compare juin 2024 et novembre 2026')).agentIntent).toBe('comparaison');
    create.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify({ semanticQuery: 's', keywordQuery: 'k', isSmallTalk: false, agentIntent: 'autre' }) } }],
      usage: null,
    });
    expect((await rewriteQuery('Bonjour')).agentIntent).toBe('aucun');
  });
});
