import { describe, expect, it } from 'vitest';
import { DEFAULT_WIDGET_TEASER, WIDGET_TEASER_SNOOZE_MS, teaserAllowed, widgetTeaserText } from './widgetTeaser';

describe('widgetTeaserText', () => {
  it('uses the default text when none is set, the owner text otherwise', () => {
    expect(widgetTeaserText(true, null)).toBe(DEFAULT_WIDGET_TEASER);
    expect(widgetTeaserText(true, '   ')).toBe(DEFAULT_WIDGET_TEASER);
    expect(widgetTeaserText(true, ' Un projet de voyage ? ')).toBe('Un projet de voyage ?');
    expect(widgetTeaserText(true, 'x'.repeat(200))).toHaveLength(120);
  });

  it('shows nothing when the owner turned it off', () => {
    expect(widgetTeaserText(false, 'Bonjour')).toBeUndefined();
  });
});

describe('teaserAllowed', () => {
  const now = 1_800_000_000_000;

  it('shows the bubble to a new visitor', () => {
    expect(teaserAllowed(null, false, now)).toBe(true);
  });

  it('never shows it again once the visitor has opened the chat', () => {
    expect(teaserAllowed(null, true, now)).toBe(false);
  });

  it('waits 7 days after the visitor closed it', () => {
    expect(teaserAllowed(String(now - 1000), false, now)).toBe(false);
    expect(teaserAllowed(String(now - WIDGET_TEASER_SNOOZE_MS), false, now)).toBe(true);
    expect(teaserAllowed('pas un nombre', false, now)).toBe(true);
  });
});
