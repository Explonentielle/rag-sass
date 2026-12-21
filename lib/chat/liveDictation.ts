import { describeFailedResponse } from '@/lib/userErrors';

// Dictée en direct (roadmap V2 P6.14) : le micro part en WebRTC vers OpenAI avec un jeton de nos routes, le texte revient par morceaux.

const OPENAI_REALTIME_CALLS_URL = 'https://api.openai.com/v1/realtime/calls';
const CONNECT_TIMEOUT_MS = 8000;
// Attente du texte final après validation ; au-delà, le texte déjà reçu est gardé.
const FINAL_TRANSCRIPT_TIMEOUT_MS = 4000;

/** Texte reçu, par segment de parole, dans l'ordre d'arrivée. */
export interface TranscriptState {
  order: string[];
  texts: Record<string, string>;
}

export const EMPTY_TRANSCRIPT: TranscriptState = { order: [], texts: {} };

/** Applique un événement de transcription : un morceau s'ajoute à son segment, le texte final le remplace. */
export function applyTranscriptionEvent(state: TranscriptState, event: unknown): TranscriptState {
  if (!event || typeof event !== 'object') return state;
  const { type, item_id: itemId, delta, transcript } = event as Record<string, unknown>;
  if (typeof itemId !== 'string') return state;
  let text: string;
  if (type === 'conversation.item.input_audio_transcription.delta' && typeof delta === 'string') {
    text = (state.texts[itemId] ?? '') + delta;
  } else if (type === 'conversation.item.input_audio_transcription.completed' && typeof transcript === 'string') {
    text = transcript;
  } else {
    return state;
  }
  const order = state.order.includes(itemId) ? state.order : [...state.order, itemId];
  return { order, texts: { ...state.texts, [itemId]: text } };
}

/** Texte complet de la dictée, segments séparés par une espace. */
export function transcriptText(state: TranscriptState): string {
  return state.order
    .map((id) => (state.texts[id] ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

/** Refus de nos routes (quota, plafond du jour, réglage) : à montrer tel quel, sans repli sur l'ancienne dictée. */
export class LiveDictationRefused extends Error {}

export interface LiveDictation {
  /** Arrête le micro, attend le texte final et solde la durée réelle ; renvoie le texte complet. */
  stop: () => Promise<string>;
}

/** Ouvre une dictée en direct ; null si OpenAI est injoignable (repli sur l'ancienne dictée), LiveDictationRefused si nos routes refusent. */
export async function startLiveDictation(params: {
  stream: MediaStream;
  url: string;
  payload: Record<string, string>;
  onText: (text: string) => void;
  onAutoStop: () => void;
}): Promise<LiveDictation | null> {
  const { stream, url, payload, onText, onAutoStop } = params;
  if (typeof RTCPeerConnection === 'undefined') return null;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => null);
  if (!res) return null;
  if (!res.ok) {
    if (res.status >= 500) return null;
    throw new LiveDictationRefused(describeFailedResponse(res.status, await res.text().catch(() => '')));
  }
  const session = await res.json().catch(() => null);
  if (typeof session?.clientSecret !== 'string' || typeof session?.sessionId !== 'string') return null;
  const maxSeconds = typeof session.maxSeconds === 'number' ? session.maxSeconds : 60;

  const settle = (seconds: number) =>
    fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, sessionId: session.sessionId, seconds }),
      keepalive: true,
    }).catch(() => undefined);

  const track = stream.getAudioTracks()[0];
  const pc = new RTCPeerConnection();
  let state = EMPTY_TRANSCRIPT;
  let finalReceived: (() => void) | null = null;

  try {
    if (!track) throw new Error('micro sans piste audio');
    pc.addTrack(track, stream);
    const channel = pc.createDataChannel('oai-events');
    channel.onmessage = (e) => {
      let event: unknown;
      try {
        event = JSON.parse(typeof e.data === 'string' ? e.data : '');
      } catch {
        return;
      }
      const type = (event as { type?: unknown } | null)?.type;
      const next = applyTranscriptionEvent(state, event);
      if (next !== state) {
        state = next;
        onText(transcriptText(state));
      }
      // Texte final, échec de la transcription ou erreur (tampon vide si rien n'a été dit) : plus rien à attendre.
      if (
        type === 'conversation.item.input_audio_transcription.completed' ||
        type === 'conversation.item.input_audio_transcription.failed' ||
        type === 'error'
      ) {
        finalReceived?.();
      }
    };

    const opened = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('connexion trop longue')), CONNECT_TIMEOUT_MS);
      channel.onopen = () => {
        clearTimeout(timer);
        resolve();
      };
    });

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const answer = await fetch(OPENAI_REALTIME_CALLS_URL, {
      method: 'POST',
      body: offer.sdp,
      headers: { Authorization: `Bearer ${session.clientSecret}`, 'Content-Type': 'application/sdp' },
    });
    if (!answer.ok) throw new Error(`connexion refusée (${answer.status})`);
    await pc.setRemoteDescription({ type: 'answer', sdp: await answer.text() });
    await opened;

    const startedAt = Date.now();
    let stopping: Promise<string> | null = null;
    const autoStop = setTimeout(onAutoStop, maxSeconds * 1000);

    const stop = () => {
      stopping ??= (async () => {
        clearTimeout(autoStop);
        track.enabled = false;
        const final = new Promise<void>((resolve) => {
          finalReceived = resolve;
          setTimeout(resolve, FINAL_TRANSCRIPT_TIMEOUT_MS);
        });
        if (channel.readyState === 'open') channel.send(JSON.stringify({ type: 'input_audio_buffer.commit' }));
        await final;
        pc.close();
        void settle((Date.now() - startedAt) / 1000);
        return transcriptText(state);
      })();
      return stopping;
    };
    return { stop };
  } catch {
    pc.close();
    void settle(0);
    return null;
  }
}
