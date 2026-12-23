import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEARCH_PLACEHOLDER,
  MAX_SEARCH_PLACEHOLDER_CHARS,
  SEARCH_HEIGHT_MESSAGE_SOURCE,
  bubbleEmbedSnippet,
  readSearchPlaceholder,
  resolveEmbedMode,
  searchEmbedSnippet,
  searchHeightMessage,
  unavailableMessage,
} from './embedSearch';

describe('resolveEmbedMode', () => {
  it('keeps the bubble and the raw iframe as before', () => {
    expect(resolveEmbedMode({ widget: '1' })).toBe('bubble');
    expect(resolveEmbedMode({})).toBe('frame');
    expect(resolveEmbedMode({ widget: '0' })).toBe('frame');
  });

  it('switches to the search bar with ?mode=search', () => {
    expect(resolveEmbedMode({ mode: 'search' })).toBe('search');
  });

  it('gives the bubble priority when both are present', () => {
    expect(resolveEmbedMode({ widget: '1', mode: 'search' })).toBe('bubble');
  });

  it('ignores unknown or repeated values', () => {
    expect(resolveEmbedMode({ mode: 'SEARCH' })).toBe('frame');
    expect(resolveEmbedMode({ mode: ['search', 'search'] })).toBe('frame');
  });
});

describe('readSearchPlaceholder', () => {
  it('falls back to the default text', () => {
    expect(readSearchPlaceholder(undefined)).toBe(DEFAULT_SEARCH_PLACEHOLDER);
    expect(readSearchPlaceholder('   ')).toBe(DEFAULT_SEARCH_PLACEHOLDER);
    expect(readSearchPlaceholder(['a', 'b'])).toBe(DEFAULT_SEARCH_PLACEHOLDER);
  });

  it('keeps the site text on one line, trimmed and capped', () => {
    expect(readSearchPlaceholder('  Rechercher\n un   séjour ')).toBe('Rechercher un séjour');
    const long = readSearchPlaceholder('x'.repeat(200));
    expect(long).toHaveLength(MAX_SEARCH_PLACEHOLDER_CHARS);
  });
});

describe('searchHeightMessage', () => {
  it('sends only a rounded-up height with the source widget.js expects', () => {
    expect(searchHeightMessage(312.2)).toEqual({ source: SEARCH_HEIGHT_MESSAGE_SOURCE, height: 313 });
    expect(searchHeightMessage(-5).height).toBe(0);
    expect(SEARCH_HEIGHT_MESSAGE_SOURCE).toBe('corpus-search');
  });
});

describe('embed snippets', () => {
  it('builds the bubble code', () => {
    expect(bubbleEmbedSnippet('https://app.example', 'abc')).toBe(
      '<script\n  src="https://app.example/widget.js"\n  data-chatbot-id="abc"\n></script>'
    );
  });

  it('builds the search bar code with its container first', () => {
    const code = searchEmbedSnippet('https://app.example', 'abc');
    expect(code.startsWith('<div data-corpus-search></div>\n<script')).toBe(true);
    expect(code).toContain('src="https://app.example/widget.js"');
    expect(code).toContain('data-chatbot-id="abc"');
    expect(code).toContain('data-mode="search"');
  });
});

// Roadmap V2 P6.18 : message compris par public/widget.js, sans aucun motif ni chiffre.
describe('unavailableMessage', () => {
  it('uses the source each mode of widget.js listens to', () => {
    expect(unavailableMessage('bubble')).toEqual({ source: 'corpus-widget', unavailable: true });
    expect(unavailableMessage('search')).toEqual({ source: 'corpus-search', unavailable: true });
  });
});
