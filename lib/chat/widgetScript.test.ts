import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM, type DOMWindow } from 'jsdom';
import { describe, expect, it } from 'vitest';

// public/widget.js n'est pas un module importable : exécuté tel quel dans une page jsdom, sans réseau (roadmap V2 G2).
const WIDGET_SOURCE = readFileSync(path.resolve(__dirname, '../../public/widget.js'), 'utf-8');

async function pageWith(bodyHtml: string): Promise<DOMWindow> {
  const dom = new JSDOM(`<!DOCTYPE html><html><body>${bodyHtml}</body></html>`, {
    url: 'https://client.example/recherche',
    runScripts: 'outside-only',
  });
  const { window } = dom;
  if (window.document.readyState !== 'complete') {
    await new Promise((resolve) => window.addEventListener('load', resolve));
  }
  return window;
}

function runWidget(window: DOMWindow, attrs: Record<string, string>): { errors: unknown[][] } {
  const script = window.document.createElement('script');
  script.src = 'https://corpus.example/widget.js';
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  window.document.body.appendChild(script);
  Object.defineProperty(window.document, 'currentScript', { value: script, configurable: true });
  const errors: unknown[][] = [];
  window.console.error = (...args: unknown[]) => void errors.push(args);
  window.eval(WIDGET_SOURCE);
  return { errors };
}

function postFrom(window: DOMWindow, source: unknown, data: unknown) {
  const event = new window.Event('message');
  Object.defineProperty(event, 'source', { value: source });
  Object.defineProperty(event, 'data', { value: data });
  window.dispatchEvent(event);
}

describe('public/widget.js, bubble mode', () => {
  it('still creates the floating bubble iframe', async () => {
    const window = await pageWith('');
    runWidget(window, { 'data-chatbot-id': 'abc', 'data-primary-color': '#0f766e' });
    const iframes = window.document.querySelectorAll('iframe');
    expect(iframes).toHaveLength(1);
    expect(iframes[0].src).toBe('https://corpus.example/embed/abc?widget=1&color=%230f766e');
    expect(iframes[0].style.position).toBe('fixed');
    expect(iframes[0].getAttribute('allow')).toBe('microphone');
  });

  // Roadmap V2 P6.18 : quota du mois épuisé en mode block, la page /embed le signale et la bulle disparaît.
  it('hides the bubble when its own iframe says the assistant is unavailable', async () => {
    const window = await pageWith('');
    runWidget(window, { 'data-chatbot-id': 'abc' });
    const frame = window.document.querySelector('iframe')!;

    postFrom(window, {}, { source: 'corpus-widget', unavailable: true });
    postFrom(window, frame.contentWindow, { source: 'corpus-search', unavailable: true });
    expect(frame.style.display).toBe('');

    postFrom(window, frame.contentWindow, { source: 'corpus-widget', unavailable: true });
    expect(frame.style.display).toBe('none');
  });
});

describe('public/widget.js, search mode', () => {
  it('puts a full-width search iframe inside the container, with color and placeholder', async () => {
    const window = await pageWith('<header><div data-corpus-search class="site-search"></div></header>');
    runWidget(window, {
      'data-chatbot-id': 'abc',
      'data-mode': 'search',
      'data-primary-color': '#0f766e',
      'data-placeholder': 'Rechercher un séjour',
    });
    const container = window.document.querySelector('[data-corpus-search]')!;
    const iframes = window.document.querySelectorAll('iframe');
    expect(iframes).toHaveLength(1);
    const frame = iframes[0];
    expect(frame.parentElement).toBe(container);
    expect(container.className).toBe('site-search');
    expect(container.hasAttribute('data-corpus-search-ready')).toBe(true);
    expect(frame.src).toBe(
      'https://corpus.example/embed/abc?mode=search&color=%230f766e&placeholder=Rechercher%20un%20s%C3%A9jour'
    );
    expect(frame.style.width).toBe('100%');
    expect(frame.style.position).toBe('');
    expect(frame.title).toBe('Recherche Corpus.ai');
  });

  it('omits the optional parameters when absent', async () => {
    const window = await pageWith('<div data-corpus-search></div>');
    runWidget(window, { 'data-chatbot-id': 'abc', 'data-mode': 'search' });
    expect(window.document.querySelector('iframe')!.src).toBe('https://corpus.example/embed/abc?mode=search');
  });

  it('follows the height sent by its own iframe only', async () => {
    const window = await pageWith('<div data-corpus-search></div>');
    runWidget(window, { 'data-chatbot-id': 'abc', 'data-mode': 'search' });
    const frame = window.document.querySelector('iframe')!;
    expect(frame.style.height).toBe('96px');
    expect(frame.contentWindow).not.toBeNull();

    postFrom(window, frame.contentWindow, { source: 'corpus-search', height: 431.4 });
    expect(frame.style.height).toBe('432px');

    postFrom(window, {}, { source: 'corpus-search', height: 900 });
    postFrom(window, null, { source: 'corpus-search', height: 900 });
    postFrom(window, frame.contentWindow, { source: 'corpus-widget', open: true });
    postFrom(window, frame.contentWindow, { source: 'corpus-search', height: '900' });
    expect(frame.style.height).toBe('432px');

    postFrom(window, frame.contentWindow, { source: 'corpus-search', height: 1e9 });
    expect(frame.style.height).toBe('20000px');
  });

  it('hides the search bar when its own iframe says the assistant is unavailable (roadmap V2 P6.18)', async () => {
    const window = await pageWith('<div data-corpus-search></div>');
    runWidget(window, { 'data-chatbot-id': 'abc', 'data-mode': 'search' });
    const frame = window.document.querySelector('iframe')!;

    postFrom(window, {}, { source: 'corpus-search', unavailable: true });
    postFrom(window, frame.contentWindow, { source: 'corpus-widget', unavailable: true });
    expect(frame.style.display).toBe('block');

    postFrom(window, frame.contentWindow, { source: 'corpus-search', unavailable: true });
    expect(frame.style.display).toBe('none');
  });

  it('gives each search script its own container', async () => {
    const window = await pageWith('<div id="a" data-corpus-search></div><div id="b" data-corpus-search></div>');
    runWidget(window, { 'data-chatbot-id': 'abc', 'data-mode': 'search' });
    runWidget(window, { 'data-chatbot-id': 'def', 'data-mode': 'search' });
    expect(window.document.querySelector('#a iframe')!.getAttribute('src')).toContain('/embed/abc?');
    expect(window.document.querySelector('#b iframe')!.getAttribute('src')).toContain('/embed/def?');
  });

  it('reports a missing container instead of falling back to the bubble', async () => {
    const window = await pageWith('');
    const { errors } = runWidget(window, { 'data-chatbot-id': 'abc', 'data-mode': 'search' });
    expect(window.document.querySelectorAll('iframe')).toHaveLength(0);
    expect(errors).toHaveLength(1);
  });
});
