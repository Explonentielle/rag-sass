import { describe, expect, it } from 'vitest';
import { GENERIC_ERROR_MESSAGE } from '@/lib/userErrors';
import { applyAnswerEvent, parseSseChunk, readSseStream, updateLastMessage, type StreamedAnswer } from './chatStream';

function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

describe('parseSseChunk', () => {
  it('reads every event of a chunk', () => {
    expect(parseSseChunk(sse('token', { text: 'Bon' }) + sse('done', {}))).toEqual([
      { event: 'token', data: { text: 'Bon' } },
      { event: 'done', data: {} },
    ]);
  });

  it('defaults to a message event with empty data', () => {
    expect(parseSseChunk('data: {"a":1}\n\n')).toEqual([{ event: 'message', data: { a: 1 } }]);
    expect(parseSseChunk('event: ping\n\n')).toEqual([{ event: 'ping', data: {} }]);
  });
});

describe('readSseStream', () => {
  it('rebuilds events cut across network packets', async () => {
    const full = sse('conversation', { conversationId: 'c1' }) + sse('token', { text: 'Bonjour é' }) + sse('done', { messageId: 'm1' });
    const chunks = [full.slice(0, 10), full.slice(10, 47), full.slice(47)];
    const seen: { event: string; data: unknown }[] = [];
    await readSseStream(streamOf(chunks), (event, data) => seen.push({ event, data }));
    expect(seen).toEqual([
      { event: 'conversation', data: { conversationId: 'c1' } },
      { event: 'token', data: { text: 'Bonjour é' } },
      { event: 'done', data: { messageId: 'm1' } },
    ]);
  });

  it('ignores an unfinished event at the end of the stream', async () => {
    const seen: string[] = [];
    await readSseStream(streamOf([sse('token', { text: 'a' }), 'event: token\ndata: {"text":"b"}']), (event) => seen.push(event));
    expect(seen).toEqual(['token']);
  });
});

describe('applyAnswerEvent', () => {
  const empty: StreamedAnswer = { content: '' };

  it('appends streamed text', () => {
    const once = applyAnswerEvent(empty, 'token', { text: 'Bon' });
    expect(applyAnswerEvent(once, 'token', { text: 'jour' }).content).toBe('Bonjour');
  });

  it('stores sources, product cards and working notes', () => {
    expect(applyAnswerEvent(empty, 'sources', { sources: ['a.pdf'] }).sources).toEqual(['a.pdf']);
    const product = { title: 'Isolant', url: null, images: [], price: '12 €', availability: 'En stock' };
    expect(applyAnswerEvent(empty, 'products', { products: [product] }).products).toEqual([product]);
    expect(applyAnswerEvent(empty, 'notes', { notes: 'calcul' }).workingNotes).toBe('calcul');
  });

  it('ignores invalid product and notes payloads', () => {
    expect(applyAnswerEvent(empty, 'products', { products: 'x' })).toBe(empty);
    expect(applyAnswerEvent(empty, 'notes', { notes: 3 })).toBe(empty);
  });

  it('shows the server message on error, a generic one otherwise', () => {
    expect(applyAnswerEvent(empty, 'error', { message: 'Quota atteint' }).error).toBe('Quota atteint');
    expect(applyAnswerEvent(empty, 'error', {}).error).toBe(GENERIC_ERROR_MESSAGE);
  });

  it('marks truncation and the saved message id', () => {
    expect(applyAnswerEvent(empty, 'truncated', {}).truncated).toBe(true);
    expect(applyAnswerEvent(empty, 'done', { messageId: 'm1' })).toEqual({ content: '', id: 'm1', feedback: null });
    expect(applyAnswerEvent(empty, 'done', {})).toBe(empty);
  });

  it('leaves the answer untouched for other events', () => {
    expect(applyAnswerEvent(empty, 'conversation', { conversationId: 'c1' })).toBe(empty);
    expect(applyAnswerEvent(empty, 'status', { step: 'writing' })).toBe(empty);
  });

  it('garde la durée des étapes', () => {
    const timings = { prepare: 1, retrieval: null, firstWord: 2, write: 3, thinks: true, toolCalls: 0 };
    expect(applyAnswerEvent({ content: 'a' }, 'timings', timings)).toEqual({ content: 'a', timings });
  });

  it('keeps extra fields of the caller type', () => {
    const turn = { question: 'isolant', content: '' };
    expect(applyAnswerEvent(turn, 'token', { text: 'Oui' })).toEqual({ question: 'isolant', content: 'Oui' });
  });
});

describe('updateLastMessage', () => {
  it('replaces only the last message', () => {
    const list = [{ content: 'a' }, { content: 'b' }];
    const next = updateLastMessage(list, (m) => ({ ...m, content: m.content + '!' }));
    expect(next).toEqual([{ content: 'a' }, { content: 'b!' }]);
    expect(list[1].content).toBe('b');
  });

  it('returns the same array when nothing changes', () => {
    const list = [{ content: 'a' }];
    expect(updateLastMessage(list, (m) => m)).toBe(list);
    const none: { content: string }[] = [];
    expect(updateLastMessage(none, (m) => ({ ...m, content: 'x' }))).toBe(none);
  });
});
