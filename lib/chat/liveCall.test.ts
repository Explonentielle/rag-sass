// Tests de la dictée en direct ouverte et raccrochée par le serveur (roadmap V2 P6.31).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const log = { logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() };
vi.mock('@/lib/logger', () => log);
const createSecret = vi.fn(async (_id: string, _ttl?: number) => ({ value: 'ek_test', expiresAt: 0 }));
vi.mock('@/lib/ai/openai', () => ({ createLiveTranscriptionSecret: createSecret }));

const { callIdFromLocation, enforceLiveCallLimit, hangUpLiveCall, isSdpOffer, openLiveCall } = await import('./liveCall');

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('OPENAI_API_KEY', 'sk-projet');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  fetchMock.mockReset();
});

const keyOf = (n: number) => (fetchMock.mock.calls[n][1].headers as Record<string, string>).Authorization;

describe('openLiveCall', () => {
  it('opens the session with the temporary secret and keeps the call id', async () => {
    fetchMock.mockResolvedValue(new Response('v=0 answer', { status: 201, headers: { Location: '/v1/realtime/calls/rtc_abc123' } }));
    const call = await openLiveCall({ safetyId: 'visitor:v1', sdp: 'v=0 offer', maxSeconds: 60 });
    expect(call).toEqual({ callId: 'rtc_abc123', answer: 'v=0 answer', secret: 'ek_test' });
    expect(createSecret).toHaveBeenCalledWith('visitor:v1', 180);
    expect(fetchMock.mock.calls[0][1].body).toBe('v=0 offer');
  });

  it('refuses a session that could not be hung up', async () => {
    fetchMock.mockResolvedValue(new Response('v=0 answer', { status: 201 }));
    await expect(openLiveCall({ safetyId: 'x', sdp: 'v=0', maxSeconds: 60 })).rejects.toThrow('sans identifiant');
  });

  it('fails when OpenAI refuses', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 400 }));
    await expect(openLiveCall({ safetyId: 'x', sdp: 'v=0', maxSeconds: 60 })).rejects.toThrow('400');
  });
});

describe('hang up', () => {
  const call = { callId: 'rtc_abc123', answer: '', secret: 'ek_test' };

  it('stops at the project key when it works, else tries the session secret', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await hangUpLiveCall(call)).toEqual([200]);
    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await hangUpLiveCall(call)).toEqual([404, 200]);
    expect([keyOf(0), keyOf(1)]).toEqual(['Bearer sk-projet', 'Bearer ek_test']);
  });

  it('hangs up only after the maximum duration, whatever the browser does', async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    const done = enforceLiveCallLimit(call, 60, { chatbotId: 'c1' });
    await vi.advanceTimersByTimeAsync(69_000);
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    await done;
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.openai.com/v1/realtime/calls/rtc_abc123/hangup');
    expect(log.logWarn).not.toHaveBeenCalled();
  });

  it('warns when the call may still be running', async () => {
    vi.useFakeTimers();
    fetchMock.mockRejectedValue(new Error('réseau'));
    const done = enforceLiveCallLimit(call, 1, {});
    await vi.advanceTimersByTimeAsync(11_000);
    await done;
    expect(log.logWarn).toHaveBeenCalledWith('dictation.hangup_failed', { statuses: [0, 0] });
  });
});

describe('inputs', () => {
  it('accepts only a reasonable WebRTC offer', () => {
    expect(isSdpOffer('v=0\r\no=-')).toBe(true);
    for (const bad of [undefined, 12, '', 'bonjour', `v=0${'x'.repeat(20_000)}`]) expect(isSdpOffer(bad)).toBe(false);
  });

  it('reads the call id from a path or a full address', () => {
    expect(callIdFromLocation('https://api.openai.com/v1/realtime/calls/rtc_abc123?x=1')).toBe('rtc_abc123');
    for (const bad of [null, '', '/v1/realtime/calls/', '/v1/a b c d e f']) expect(callIdFromLocation(bad)).toBeNull();
  });
});
