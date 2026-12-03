import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));

import { toChatTurns, type StoredMessage } from '@/lib/chat/conversations';

// Données lues par les outils (item 86) : rendues au modèle avec les 2
// dernières réponses qui en ont, pour qu'une question de suivi s'en serve.
const msg = (id: string, role: 'user' | 'assistant', content: string, workingNotes: string | null = null): StoredMessage => ({
  id,
  role,
  content,
  sources: null,
  feedback: null,
  workingNotes,
});

describe('toChatTurns', () => {
  it('attaches the working notes of the last two answers that have some', () => {
    const turns = toChatTurns([
      msg('1', 'user', 'q1'),
      msg('2', 'assistant', 'r1', 'notes-1'),
      msg('3', 'user', 'q2'),
      msg('4', 'assistant', 'r2', 'notes-2'),
      msg('5', 'user', 'q3'),
      msg('6', 'assistant', 'r3', 'notes-3'),
      msg('7', 'assistant', 'r4'),
    ]);
    expect(turns[1].content).toBe('r1');
    expect(turns[3].content).toContain('notes-2');
    expect(turns[5].content).toContain('notes-3');
    expect(turns[6].content).toBe('r4');
  });

  it('leaves a conversation without tools unchanged', () => {
    expect(toChatTurns([msg('1', 'user', 'q'), msg('2', 'assistant', 'r')])).toEqual([
      { role: 'user', content: 'q' },
      { role: 'assistant', content: 'r' },
    ]);
  });
});
