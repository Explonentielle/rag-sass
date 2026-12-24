import { describe, expect, it } from 'vitest';
import { needsSecondFactor, safeNextPath, secondFactorGate } from './secondFactor';

const token = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;
const verified = { factors: [{ status: 'verified' }] };

describe('needsSecondFactor', () => {
  it('asks for the code only when a verified factor exists and the session has not used it', () => {
    expect(needsSecondFactor(verified, token({ aal: 'aal1' }))).toBe(true);
    expect(needsSecondFactor(verified, token({ aal: 'aal2' }))).toBe(false);
    expect(needsSecondFactor({ factors: [{ status: 'unverified' }] }, token({ aal: 'aal1' }))).toBe(false);
    expect(needsSecondFactor({}, token({ aal: 'aal1' }))).toBe(false);
    expect(needsSecondFactor(null, null)).toBe(false);
  });

  it('stays closed when the token cannot be read', () => {
    expect(needsSecondFactor(verified, undefined)).toBe(true);
    expect(needsSecondFactor(verified, 'not-a-token')).toBe(true);
  });
});

describe('secondFactorGate', () => {
  it('covers the dashboard, the password page and the member API, not the visitor routes', () => {
    expect(secondFactorGate('/dashboard/settings')).toBe('redirect');
    expect(secondFactorGate('/set-password')).toBe('redirect');
    expect(secondFactorGate('/api/chatbots/1')).toBe('refuse');
    expect(secondFactorGate('/api/public-chat/config')).toBe('pass');
    expect(secondFactorGate('/api/public-chatter')).toBe('refuse');
    expect(secondFactorGate('/verification')).toBe('pass');
    expect(secondFactorGate('/')).toBe('pass');
  });
});

describe('safeNextPath', () => {
  it('only returns to the app', () => {
    expect(safeNextPath('/dashboard/chatbots?x=1')).toBe('/dashboard/chatbots?x=1');
    expect(safeNextPath('/set-password?mode=reset')).toBe('/set-password?mode=reset');
    expect(safeNextPath('//evil.test')).toBe('/dashboard');
    expect(safeNextPath('https://evil.test/dashboard')).toBe('/dashboard');
    expect(safeNextPath('/dashboard.evil.test')).toBe('/dashboard');
    expect(safeNextPath(null)).toBe('/dashboard');
  });
});
