// Relance de panier du widget (roadmap V2 P6.36) : message reçu de public/widget.js, textes et code d'installation.

import { WIDGET_TEASER_MAX_CHARS } from '@/lib/chat/widgetTeaser';

/** Source du message envoyé par public/widget.js à l'iframe (même valeur en dur là-bas). */
export const CART_MESSAGE_SOURCE = 'corpus-cart';
const MAX_PRODUCT_CHARS = 120;
/** Au-delà, le nom du produit ne tient pas dans la bulle : texte général. */
const MAX_PRODUCT_CHARS_IN_BUBBLE = 60;

export interface CartReminder {
  text: string;
  questions: string[];
}

function cleanText(raw: unknown, max: number): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** Relance à afficher, ou null si le message n'est pas une relance de panier valable. */
export function readCartReminder(data: unknown): CartReminder | null {
  if (!data || typeof data !== 'object') return null;
  const { source, products, message } = data as { source?: unknown; products?: unknown; message?: unknown };
  if (source !== CART_MESSAGE_SOURCE || !Array.isArray(products)) return null;
  const names = products.map((p) => cleanText(p, MAX_PRODUCT_CHARS)).filter(Boolean);
  if (names.length === 0) return null;

  const only = names.length === 1 ? names[0] : null;
  const short = only && only.length <= MAX_PRODUCT_CHARS_IN_BUBBLE ? only : null;
  const custom = cleanText(message, 400).split('{produit}').join(short ?? 'votre panier').slice(0, WIDGET_TEASER_MAX_CHARS);
  const text =
    custom ||
    (short
      ? `Une question sur « ${short} » avant de commander ?`
      : 'Une question sur votre panier avant de commander ? Livraison, stock, quantités : je vous réponds.');

  // Le nom du produit est dans la question : l'assistant ne connaît pas le panier.
  const questions = ['Quels sont les délais et les frais de livraison ?', ...names.slice(0, 2).map((name) => `${name} : est-ce en stock ?`)];
  if (only) questions.push(`Que me faut-il d’autre avec ${only} ?`);
  return { text, questions };
}

/** Code de la bulle avec la relance activée. */
export function cartReminderSnippet(origin: string, chatbotId: string): string {
  return `<script\n  src="${origin}/widget.js"\n  data-chatbot-id="${chatbotId}"\n  data-cart-reminder="on"\n  data-cart-delay="4"\n></script>`;
}

/** Lignes que la boutique appelle : à chaque changement du panier, puis quand la commande est passée. */
export const CART_CHANGED_SNIPPET = `window.corpusCart = window.corpusCart || [];
corpusCart.push(['cart', ['Nom du produit 1', 'Nom du produit 2']]);`;
export const CART_PURCHASED_SNIPPET = `window.corpusCart = window.corpusCart || [];
corpusCart.push(['purchase']);`;
