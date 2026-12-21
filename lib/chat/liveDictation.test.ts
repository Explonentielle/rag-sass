// Tests de la dictée en direct (roadmap V2 P6.14) : texte reçu par morceaux et durée soldée ; la connexion WebRTC reste hors test.

import { describe, it, expect } from 'vitest';
import { EMPTY_TRANSCRIPT, applyTranscriptionEvent, transcriptText } from './liveDictation';
import { settledDictationSeconds } from './dictationRules';

const delta = (itemId: string, text: string) => ({
  type: 'conversation.item.input_audio_transcription.delta',
  item_id: itemId,
  delta: text,
});
const completed = (itemId: string, text: string) => ({
  type: 'conversation.item.input_audio_transcription.completed',
  item_id: itemId,
  transcript: text,
});

describe('applyTranscriptionEvent', () => {
  it('builds the text piece by piece as deltas arrive', () => {
    let state = EMPTY_TRANSCRIPT;
    state = applyTranscriptionEvent(state, delta('a', 'Bonjour,'));
    expect(transcriptText(state)).toBe('Bonjour,');
    state = applyTranscriptionEvent(state, delta('a', ' je cherche'));
    state = applyTranscriptionEvent(state, delta('a', ' un circuit'));
    expect(transcriptText(state)).toBe('Bonjour, je cherche un circuit');
  });

  it('replaces the pieces with the final transcript', () => {
    let state = applyTranscriptionEvent(EMPTY_TRANSCRIPT, delta('a', 'je cherche un circui'));
    state = applyTranscriptionEvent(state, completed('a', 'Je cherche un circuit.'));
    expect(transcriptText(state)).toBe('Je cherche un circuit.');
  });

  it('keeps segments in their order of arrival', () => {
    let state = applyTranscriptionEvent(EMPTY_TRANSCRIPT, delta('a', 'Premier.'));
    state = applyTranscriptionEvent(state, delta('b', 'Second.'));
    state = applyTranscriptionEvent(state, completed('a', 'Premier !'));
    expect(transcriptText(state)).toBe('Premier ! Second.');
  });

  it('ignores other events without changing the state', () => {
    const state = applyTranscriptionEvent(EMPTY_TRANSCRIPT, delta('a', 'Texte'));
    expect(applyTranscriptionEvent(state, { type: 'input_audio_buffer.committed', item_id: 'b' })).toBe(state);
    expect(applyTranscriptionEvent(state, { type: 'error', error: { message: 'x' } })).toBe(state);
    expect(applyTranscriptionEvent(state, null)).toBe(state);
  });
});

describe('settledDictationSeconds', () => {
  it('rounds the real duration up, capped at the maximum', () => {
    expect(settledDictationSeconds(12.2, 60)).toBe(13);
    expect(settledDictationSeconds(95, 60)).toBe(60);
    expect(settledDictationSeconds(-4, 60)).toBe(0);
  });

  it('keeps the maximum when the duration is missing or invalid', () => {
    expect(settledDictationSeconds(undefined, 60)).toBe(60);
    expect(settledDictationSeconds('12', 60)).toBe(60);
    expect(settledDictationSeconds(Number.NaN, 180)).toBe(180);
  });
});
