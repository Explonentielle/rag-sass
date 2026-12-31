import type { ProductCard } from '@/lib/chat/productCards';
import type { AnswerTimings } from '@/lib/chat/answerTimings';
import { GENERIC_ERROR_MESSAGE } from '@/lib/userErrors';

// Lecture du flux SSE des routes de chat, partagée par le chat (components/ChatWidget.tsx) et la barre de recherche (roadmap V2 G2).

/** Réponse de l'assistant telle que le flux la remplit, événement après événement. */
export interface StreamedAnswer {
  /** Id of a stored assistant answer: set once it's saved, needed to rate it (item 59). */
  id?: string;
  feedback?: 1 | -1 | null;
  content: string;
  sources?: string[] | null;
  /** Fiches produit citées, en cartes sous la réponse (migration 0062). */
  products?: ProductCard[];
  /** Données lues par les outils de l'assistant pour cette réponse (item 86). */
  workingNotes?: string | null;
  /** Durée de chaque étape, envoyée par le chat du tableau de bord seulement. */
  timings?: AnswerTimings;
  error?: string;
  truncated?: boolean;
}

export type SseData = any;

export function parseSseChunk(chunk: string): { event: string; data: SseData }[] {
  return chunk
    .split('\n\n')
    .filter((block) => block.trim().length > 0)
    .map((block) => {
      const eventLine = block.split('\n').find((l) => l.startsWith('event: '));
      const dataLine = block.split('\n').find((l) => l.startsWith('data: '));
      const event = eventLine?.slice('event: '.length) ?? 'message';
      const data = dataLine ? JSON.parse(dataLine.slice('data: '.length)) : {};
      return { event, data };
    });
}

/** Lit le flux jusqu'au bout et appelle `onEvent` pour chaque événement complet, même coupé entre deux paquets réseau. */
export async function readSseStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: string, data: SseData) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      for (const { event, data } of parseSseChunk(part + '\n\n')) onEvent(event, data);
    }
  }
}

/** Applique un événement du flux à la réponse en cours ; même objet si l'événement ne la concerne pas ou si sa donnée est invalide. */
export function applyAnswerEvent<T extends StreamedAnswer>(message: T, event: string, data: SseData): T {
  switch (event) {
    case 'sources':
      return { ...message, sources: data.sources };
    case 'products':
      return Array.isArray(data.products) ? { ...message, products: data.products } : message;
    case 'notes':
      return typeof data.notes === 'string' ? { ...message, workingNotes: data.notes } : message;
    case 'timings':
      return { ...message, timings: data };
    case 'token':
      return { ...message, content: message.content + data.text };
    case 'error':
      return { ...message, error: typeof data.message === 'string' && data.message ? data.message : GENERIC_ERROR_MESSAGE };
    case 'truncated':
      return { ...message, truncated: true };
    case 'done':
      return typeof data.messageId === 'string' ? { ...message, id: data.messageId, feedback: null } : message;
    default:
      return message;
  }
}

/** Remplace le dernier message par `update(dernier)` ; même tableau si rien ne change (pas de rendu inutile). */
export function updateLastMessage<T>(messages: T[], update: (message: T) => T): T[] {
  if (messages.length === 0) return messages;
  const last = messages[messages.length - 1];
  const next = update(last);
  if (next === last) return messages;
  const copy = [...messages];
  copy[copy.length - 1] = next;
  return copy;
}
