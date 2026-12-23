// @vitest-environment jsdom
// Tests pour components/ui/InfoTip.tsx : bulle d'aide « i » (roadmap V2 P6.23).

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DeveloperDetails, InfoTip } from './InfoTip';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(ui: React.ReactNode) {
  act(() => root.render(ui));
  const button = container.querySelector('button')!;
  const tip = container.querySelector('[role="tooltip"]')!;
  return { button, tip };
}

describe('InfoTip', () => {
  it('names the setting for screen readers and keeps the text in the page, hidden at first', () => {
    const html = renderToStaticMarkup(<InfoTip label="Tout le site">Toutes les pages.</InfoTip>);
    expect(html).toContain('aria-label="Aide : Tout le site"');
    expect(html).toContain('role="tooltip"');
    expect(html).toContain('Toutes les pages.');
    expect(html).toContain('hidden');
  });

  it('opens on a click or a tap, and closes with Escape or a click elsewhere', () => {
    const { button, tip } = render(<InfoTip label="Unité">mm, kg</InfoTip>);
    act(() => button.click());
    expect(tip.className).toContain('block');
    expect(button.getAttribute('aria-expanded')).toBe('true');

    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(tip.className).toContain('hidden');

    act(() => button.click());
    act(() => document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })));
    expect(tip.className).toContain('hidden');
  });

  it('never ticks the checkbox of the label it sits in', () => {
    const { button } = render(
      <label>
        <input type="checkbox" />
        Tout le site
        <InfoTip label="Tout le site">Toutes les pages.</InfoTip>
      </label>
    );
    act(() => button.click());
    expect(container.querySelector('input')!.checked).toBe(false);
  });
});

describe('DeveloperDetails', () => {
  it('folds the technical details under « Pour votre développeur »', () => {
    const html = renderToStaticMarkup(<DeveloperDetails>HMAC-SHA256</DeveloperDetails>);
    expect(html).toMatch(/<details[^>]*>\s*<summary[^>]*>Pour votre développeur<\/summary>/);
    expect(html).not.toContain('open');
  });
});
