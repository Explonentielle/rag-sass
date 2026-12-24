// Double authentification (roadmap V2 P6.27) : un compte avec un code vérifié n'entre qu'avec une session « aal2 ».

interface UserWithFactors {
  factors?: { status: string }[] | null;
}

function assuranceLevel(accessToken: string | null | undefined): string | null {
  const payload = accessToken?.split('.')[1];
  if (!payload) return null;
  try {
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).aal ?? null;
  } catch {
    return null;
  }
}

export function hasSecondFactor(user: UserWithFactors | null | undefined): boolean {
  return !!user?.factors?.some((f) => f.status === 'verified');
}

/** Le jeton doit déjà avoir été validé par `auth.getUser()` : seul son niveau est lu ici. */
export function needsSecondFactor(user: UserWithFactors | null | undefined, accessToken: string | null | undefined): boolean {
  return hasSecondFactor(user) && assuranceLevel(accessToken) !== 'aal2';
}

// Routes appelées sans session (visiteurs, Stripe, tâches planifiées) : la session d'un membre n'y sert à rien.
const SESSIONLESS_API = ['/api/public-chat', '/api/webhooks', '/api/cron'];

export function secondFactorGate(pathname: string): 'redirect' | 'refuse' | 'pass' {
  const under = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  if (under('/dashboard') || under('/set-password')) return 'redirect';
  if (under('/api') && !SESSIONLESS_API.some(under)) return 'refuse';
  return 'pass';
}

/** Page à rouvrir après le code : jamais une adresse extérieure. */
export function safeNextPath(raw: string | null | undefined): string {
  return raw && /^\/(dashboard|set-password)(?=[/?]|$)/.test(raw) ? raw : '/dashboard';
}
