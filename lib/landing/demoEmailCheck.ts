import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { DEMO_CODE_MINUTES, DEMO_PASS_HOURS } from '@/lib/landing/customDemoRules';

// Email vérifié avant une démo sur mesure (roadmap V2 P6.41). Rien en base : le navigateur garde deux jetons signés,
// la demande de code (qui ne révèle pas le code), puis le laissez-passer obtenu avec le bon code.

const EMAIL_RE = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/;

interface Token {
  email: string;
  id: string;
  expires: number;
}

/** Clé propre à cet usage, dérivée d'un secret que le serveur a déjà : aucune variable à poser. */
function signingKey(): Buffer {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Signature des démos impossible : SUPABASE_SERVICE_ROLE_KEY manquante.');
  return createHmac('sha256', secret).update('custom-demo-email:v1').digest();
}

function mac(kind: 'code' | 'pass', payload: string, code = ''): Buffer {
  return createHmac('sha256', signingKey()).update(`${kind}.${payload}.${code}`).digest();
}

function seal(kind: 'code' | 'pass', token: Token, code?: string): string {
  const payload = Buffer.from(JSON.stringify(token)).toString('base64url');
  return `${payload}.${mac(kind, payload, code).toString('base64url')}`;
}

function parse(sealed: unknown): { token: Token; payload: string; signature: Buffer } | null {
  if (typeof sealed !== 'string' || sealed.length > 1000) return null;
  const [payload, signature, ...rest] = sealed.split('.');
  if (!payload || !signature || rest.length > 0) return null;
  try {
    const token = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Token;
    if (typeof token?.email !== 'string' || typeof token.id !== 'string' || typeof token.expires !== 'number') return null;
    return { token, payload, signature: Buffer.from(signature, 'base64url') };
  } catch {
    return null;
  }
}

function open(kind: 'code' | 'pass', sealed: unknown, now: number, code?: string): Token | null {
  const parsed = parse(sealed);
  if (!parsed || parsed.token.expires < now) return null;
  const expected = mac(kind, parsed.payload, code);
  return parsed.signature.length === expected.length && timingSafeEqual(parsed.signature, expected) ? parsed.token : null;
}

export function normalizeDemoEmail(input: unknown): string | null {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
}

/** Empreinte pour les compteurs, jamais l'adresse en clair (RGPD) ; « nom+essai@ » compte comme « nom@ ». */
export function demoEmailFingerprint(email: string): string {
  return createHmac('sha256', signingKey()).update(`email:${email.replace(/\+[^@]*@/, '@')}`).digest('hex').slice(0, 16);
}

export function createDemoCode(email: string, now = Date.now()): { code: string; challenge: string } {
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  return { code, challenge: seal('code', { email, id: randomUUID(), expires: now + DEMO_CODE_MINUTES * 60_000 }, code) };
}

/** Identifiant de la demande, pour compter les essais avant de regarder le code ; null si elle est illisible ou expirée. */
export function demoChallengeId(challenge: unknown, now = Date.now()): string | null {
  const parsed = parse(challenge);
  return parsed && parsed.token.expires >= now && /^[0-9a-f-]{36}$/.test(parsed.token.id) ? parsed.token.id : null;
}

/** Laissez-passer si le code est le bon, sinon null. */
export function exchangeDemoCode(challenge: unknown, code: string, now = Date.now()): string | null {
  const token = open('code', challenge, now, code);
  return token && seal('pass', { email: token.email, id: token.id, expires: now + DEMO_PASS_HOURS * 3_600_000 });
}

/** Adresse vérifiée portée par un laissez-passer encore valable. */
export function readDemoPass(pass: unknown, now = Date.now()): string | null {
  return open('pass', pass, now)?.email ?? null;
}
