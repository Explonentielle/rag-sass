import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM, type DOMWindow } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';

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

  it('gives a long invitation the height it needs, within bounds', async () => {
    const window = await pageWith('');
    runWidget(window, { 'data-chatbot-id': 'abc' });
    const frame = window.document.querySelector('iframe')!;
    for (const [sent, expected] of [[undefined, '170px'], [120, '170px'], [212.4, '213px'], [9000, '300px'], ['x', '170px']]) {
      postFrom(window, frame.contentWindow, { source: 'corpus-widget', open: false, teaser: true, teaserHeight: sent });
      expect(frame.style.height).toBe(expected);
    }
  });

  it('reste invisible tant que l’iframe n’a pas répondu (cadre bloqué par le navigateur)', async () => {
    const window = await pageWith('');
    runWidget(window, { 'data-chatbot-id': 'abc' });
    const frame = window.document.querySelector('iframe')!;
    expect(frame.style.opacity).toBe('0');
    expect(frame.style.pointerEvents).toBe('none');
    postFrom(window, frame.contentWindow, { source: 'corpus-widget', open: false, teaser: false });
    expect(frame.style.opacity).toBe('1');
    expect(frame.style.pointerEvents).toBe('auto');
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

// Roadmap V2 P6.36 : horloge simulée dans la page, le message part de widget.js vers l'iframe.
describe('public/widget.js, cart reminder', () => {
  afterEach(() => vi.useRealTimers());

  async function shop(attrs: Record<string, string>, before?: (window: DOMWindow) => void) {
    const window = await pageWith('');
    vi.useFakeTimers({ now: 1_800_000_000_000 });
    window.Date.now = () => Date.now();
    window.setInterval = ((fn: () => void, ms: number) => setInterval(fn, ms)) as unknown as typeof window.setInterval;
    // jsdom se déclare en arrière-plan par défaut.
    const hide = (hidden: boolean) => Object.defineProperty(window.document, 'hidden', { value: hidden, configurable: true });
    hide(false);
    before?.(window);
    runWidget(window, { 'data-chatbot-id': 'abc', 'data-cart-delay': '4', ...attrs });
    const frame = window.document.querySelector('iframe')!;
    const sent = vi.fn();
    Object.defineProperty(frame, 'contentWindow', { value: { postMessage: sent } });
    const state = (open: boolean) => postFrom(window, frame.contentWindow, { source: 'corpus-widget', open });
    state(false);
    const push = (...args: unknown[]) => (window as unknown as { corpusCart: { push: (a: unknown[]) => void } }).corpusCart.push(args);
    return { window, sent, push, state, hide };
  }
  const on = { 'data-cart-reminder': 'on' };
  const MIN = 60_000;

  it('does nothing and stores nothing without the option', async () => {
    const { window, sent, push } = await shop({}, (w) => Object.assign(w, { corpusCart: [] }));
    push('cart', ['Plaque BA13']);
    vi.advanceTimersByTime(60 * MIN);
    expect(sent).not.toHaveBeenCalled();
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
  });

  it('reminds once after the idle delay, even if the page sends the same cart again', async () => {
    const { sent, push } = await shop({ ...on, 'data-cart-message': 'Un doute ?' });
    push('cart', ['Plaque BA13']);
    vi.advanceTimersByTime(3 * MIN);
    expect(sent).not.toHaveBeenCalled();
    vi.advanceTimersByTime(MIN + 1000);
    expect(sent).toHaveBeenCalledWith({ source: 'corpus-cart', products: ['Plaque BA13'], message: 'Un doute ?' }, 'https://corpus.example');
    push('cart', ['Plaque BA13']);
    push('cart', ['Plaque BA13', 'Enduit']);
    vi.advanceTimersByTime(30 * MIN);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('waits while the visitor is active or chatting', async () => {
    const { window, sent, push, state } = await shop(on);
    push('cart', ['Plaque BA13']);
    vi.advanceTimersByTime(3 * MIN);
    window.dispatchEvent(new window.Event('scroll'));
    vi.advanceTimersByTime(3 * MIN);
    expect(sent).not.toHaveBeenCalled();
    state(true);
    vi.advanceTimersByTime(10 * MIN);
    expect(sent).not.toHaveBeenCalled();
    state(false);
    vi.advanceTimersByTime(4 * MIN + 1000);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('waits for the visitor to come back to a hidden tab', async () => {
    const { sent, push, hide } = await shop(on);
    push('cart', ['Plaque BA13']);
    hide(true);
    vi.advanceTimersByTime(20 * MIN);
    expect(sent).not.toHaveBeenCalled();
    hide(false);
    vi.advanceTimersByTime(1000);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('never reminds after the purchase, on the payment page or with an emptied cart', async () => {
    for (const last of [['purchase'], ['checkout'], ['cart', []]]) {
      const { sent, push } = await shop(on);
      push('cart', ['Plaque BA13']);
      push(...last);
      vi.advanceTimersByTime(30 * MIN);
      expect(sent).not.toHaveBeenCalled();
      vi.useRealTimers();
    }
  });

  it('reads the calls made before the script was loaded', async () => {
    const { sent } = await shop(on, (w) => Object.assign(w, { corpusCart: [['cart', ['Enduit']]] }));
    vi.advanceTimersByTime(4 * MIN + 1000);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('remembers the cart for a later visit only when asked, and reminds on return', async () => {
    const plain = await shop(on);
    plain.push('cart', ['Plaque BA13']);
    expect(plain.window.localStorage.length).toBe(0);
    vi.useRealTimers();

    const hour = 60 * MIN;
    const back = await shop({ ...on, 'data-cart-return': 'on' }, (w) =>
      w.localStorage.setItem('corpus-cart:abc', JSON.stringify({ items: ['Plaque BA13'], at: Date.now() - hour, reminded: false }))
    );
    back.window.dispatchEvent(new back.window.Event('mousemove'));
    vi.advanceTimersByTime(2000);
    expect(back.sent).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(back.sent).toHaveBeenCalledTimes(1);
    vi.useRealTimers();

    const old = await shop({ ...on, 'data-cart-return': 'on' }, (w) =>
      w.localStorage.setItem('corpus-cart:abc', JSON.stringify({ items: ['Plaque BA13'], at: Date.now() - 8 * 24 * hour, reminded: false }))
    );
    vi.advanceTimersByTime(10_000);
    expect(old.sent).not.toHaveBeenCalled();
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
