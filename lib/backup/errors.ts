// Erreurs des sauvegardes (roadmap V2 P6.17) : raison et champs sûrs, jamais un message ou une sortie brute (adresse, secret).

export class BackupError extends Error {
  constructor(
    readonly reason: string,
    readonly fields: Record<string, unknown> = {}
  ) {
    super(reason);
    this.name = 'BackupError';
  }
}

/** Champs journalisables d'une erreur quelconque : nom, code, statut HTTP et type d'erreur Elasticsearch. */
export function errorFields(err: unknown): Record<string, unknown> {
  if (err instanceof BackupError) return { reason: err.reason, ...err.fields };
  if (!(err instanceof Error)) return { error: typeof err };
  const withMeta = err as Error & {
    code?: unknown;
    cause?: { code?: unknown };
    meta?: { statusCode?: unknown; body?: { error?: { type?: unknown } } };
  };
  return {
    error: err.name,
    ...(typeof withMeta.code === 'string' && { code: withMeta.code }),
    ...(typeof withMeta.cause?.code === 'string' && { code: withMeta.cause.code }),
    ...(typeof withMeta.meta?.statusCode === 'number' && { status: withMeta.meta.statusCode }),
    ...(typeof withMeta.meta?.body?.error?.type === 'string' && { type: withMeta.meta.body.error.type }),
  };
}

const CONNECTION_STRING = /\b[a-z][a-z0-9+.-]*:\/\/[^\s'"]+/gi;

/** Retire d'un texte les secrets connus et toute chaîne de connexion, pour n'en journaliser qu'un diagnostic. */
export function redact(text: string, secrets: string[]): string {
  let out = text.replace(CONNECTION_STRING, '***');
  for (const secret of secrets) {
    if (secret && secret.length >= 3) out = out.split(secret).join('***');
  }
  return out;
}

/** Dernière ligne non vide d'une sortie d'erreur, expurgée et bornée : assez pour comprendre une panne. */
export function diagnosticLine(stderr: string, secrets: string[], max = 300): string {
  const lines = stderr.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const last = lines[lines.length - 1] ?? '';
  return redact(last, secrets).slice(0, max);
}
