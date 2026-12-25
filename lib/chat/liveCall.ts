import { createLiveTranscriptionSecret } from '@/lib/ai/openai';
import { logInfo, logWarn } from '@/lib/logger';

// Dictée en direct ouverte par notre serveur (roadmap V2 P6.31) : le jeton OpenAI ne va plus au navigateur, et c'est nous qui raccrochons.

const CALLS_URL = 'https://api.openai.com/v1/realtime/calls';
const MAX_SDP_LENGTH = 20_000;
const OPEN_TIMEOUT_MS = 8000;

/** Marge après la durée maximale : connexion, puis attente du texte final côté navigateur. */
export const HANGUP_GRACE_SECONDS = 10;

export interface LiveCall {
  callId: string;
  /** Réponse WebRTC à rendre au navigateur. */
  answer: string;
  secret: string;
}

export function isSdpOffer(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('v=0') && value.length <= MAX_SDP_LENGTH;
}

/** Identifiant de l'appel, dernier segment de l'en-tête Location. */
export function callIdFromLocation(location: string | null): string | null {
  const id = location?.split('?')[0].split('/').filter(Boolean).pop() ?? '';
  return /^[\w-]{6,200}$/.test(id) && id !== 'calls' ? id : null;
}

export async function openLiveCall(params: { safetyId: string; sdp: string; maxSeconds: number }): Promise<LiveCall> {
  // Le jeton doit encore être valable au moment de raccrocher.
  const secret = await createLiveTranscriptionSecret(params.safetyId, params.maxSeconds + 120);
  const res = await fetch(CALLS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret.value}`, 'Content-Type': 'application/sdp' },
    body: params.sdp,
    signal: AbortSignal.timeout(OPEN_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Appel de dictée refusé (${res.status})`);
  const callId = callIdFromLocation(res.headers.get('location'));
  // Sans identifiant on ne pourrait pas raccrocher : le navigateur se replie sur la dictée enregistrée, déjà bornée.
  if (!callId) throw new Error('Appel de dictée sans identifiant');
  return { callId, answer: await res.text(), secret: secret.value };
}

/** Raccroche avec la clé du projet, puis avec le jeton de la session si l'appel n'est pas visible par la clé. */
export async function hangUpLiveCall(call: Pick<LiveCall, 'callId' | 'secret'>): Promise<number[]> {
  const statuses: number[] = [];
  for (const key of [process.env.OPENAI_API_KEY, call.secret]) {
    const res = await fetch(`${CALLS_URL}/${call.callId}/hangup`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(OPEN_TIMEOUT_MS),
    }).catch(() => null);
    statuses.push(res?.status ?? 0);
    if (res?.ok) break;
  }
  return statuses;
}

/** À lancer dans after() : attend la durée maximale puis raccroche. Un 404 signifie en général que la dictée était déjà finie. */
export async function enforceLiveCallLimit(call: LiveCall, maxSeconds: number, logCtx: Record<string, unknown>): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, (maxSeconds + HANGUP_GRACE_SECONDS) * 1000));
  const statuses = await hangUpLiveCall(call);
  const last = statuses[statuses.length - 1];
  if ((last >= 200 && last < 300) || last === 404) logInfo('dictation.limit_enforced', { ...logCtx, statuses });
  else logWarn('dictation.hangup_failed', { ...logCtx, statuses });
}
