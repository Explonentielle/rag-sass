import { describe, expect, it } from 'vitest';
import { shouldResumeConversation } from './conversationResume';

const now = Date.parse('2026-12-21T12:00:00Z');

describe('shouldResumeConversation', () => {
  it('reopens a conversation updated less than 24 hours ago', () => {
    expect(shouldResumeConversation('2026-12-21T09:00:00Z', now)).toBe(true);
    expect(shouldResumeConversation('2026-12-20T12:00:01Z', now)).toBe(true);
  });

  it('starts fresh after 24 hours without a message, or on an unreadable date', () => {
    expect(shouldResumeConversation('2026-12-20T12:00:00Z', now)).toBe(false);
    expect(shouldResumeConversation('2026-12-01T08:00:00Z', now)).toBe(false);
    expect(shouldResumeConversation('pas une date', now)).toBe(false);
  });
});
