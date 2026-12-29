import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_CODE_MINUTES, DEMO_PASS_HOURS } from './customDemoRules';
import { createDemoCode, demoChallengeId, demoEmailFingerprint, exchangeDemoCode, normalizeDemoEmail, readDemoPass } from './demoEmailCheck';

const NOW = 1_800_000_000_000;
const other = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

beforeEach(() => vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'cle-de-test'));

describe('email vérifié de la démo sur mesure', () => {
  it('accepte une adresse normale et refuse le reste', () => {
    expect(normalizeDemoEmail('  Jean.Dupont@Exemple.FR ')).toBe('jean.dupont@exemple.fr');
    for (const bad of ['', 'jean', 'jean@exemple', 'a@b.fr, c@d.fr', 'jean@exemple.fr\nBcc: x@y.fr', `${'a'.repeat(250)}@b.fr`, 12, null]) {
      expect(normalizeDemoEmail(bad), String(bad)).toBeNull();
    }
  });

  it('échange le bon code contre un laissez-passer qui porte l’adresse', () => {
    const { code, challenge } = createDemoCode('jean@exemple.fr', NOW);
    expect(code).toMatch(/^\d{6}$/);
    const pass = exchangeDemoCode(challenge, code, NOW + 1000);
    expect(readDemoPass(pass, NOW + 2000)).toBe('jean@exemple.fr');
  });

  it('refuse un mauvais code, un code périmé et le code d’une autre demande', () => {
    const a = createDemoCode('jean@exemple.fr', NOW);
    expect(exchangeDemoCode(a.challenge, other(a.code), NOW)).toBeNull();
    expect(exchangeDemoCode(a.challenge, a.code, NOW + DEMO_CODE_MINUTES * 60_000 + 1)).toBeNull();
    expect(demoChallengeId(a.challenge, NOW + DEMO_CODE_MINUTES * 60_000 + 1)).toBeNull();
    const b = createDemoCode('jean@exemple.fr', NOW);
    if (a.code !== b.code) expect(exchangeDemoCode(b.challenge, a.code, NOW)).toBeNull();
  });

  it('ne révèle pas le code, et ne laisse ni changer l’adresse ni détourner un jeton', () => {
    const { code, challenge } = createDemoCode('jean@exemple.fr', NOW);
    const [payload, signature] = challenge.split('.');
    const content = Buffer.from(payload, 'base64url').toString('utf8');
    expect(Object.keys(JSON.parse(content)).sort()).toEqual(['email', 'expires', 'id']);
    const forged = Buffer.from(content.replace('jean@', 'paul@')).toString('base64url');
    expect(exchangeDemoCode(`${forged}.${signature}`, code, NOW)).toBeNull();
    // La demande de code n'est pas un laissez-passer.
    expect(readDemoPass(challenge, NOW)).toBeNull();
    for (const bad of [undefined, '', 'a.b', 'a.b.c', 'x'.repeat(2000)]) expect(readDemoPass(bad, NOW)).toBeNull();
  });

  it('périme le laissez-passer et le lie au secret du serveur', () => {
    const { code, challenge } = createDemoCode('jean@exemple.fr', NOW);
    const pass = exchangeDemoCode(challenge, code, NOW);
    expect(readDemoPass(pass, NOW + DEMO_PASS_HOURS * 3_600_000 + 1)).toBeNull();
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'autre-cle');
    expect(readDemoPass(pass, NOW)).toBeNull();
  });

  it('compte « nom+essai@ » comme « nom@ », sans l’adresse en clair', () => {
    expect(demoEmailFingerprint('jean+1@exemple.fr')).toBe(demoEmailFingerprint('jean@exemple.fr'));
    expect(demoEmailFingerprint('paul@exemple.fr')).not.toBe(demoEmailFingerprint('jean@exemple.fr'));
    expect(demoEmailFingerprint('jean@exemple.fr')).toMatch(/^[0-9a-f]{16}$/);
  });
});
