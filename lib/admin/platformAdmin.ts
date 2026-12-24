// Administrateurs de la plateforme (roadmap V2 P6.25) : identifiants de comptes Supabase listés dans la variable
// d'environnement ADMIN_USER_IDS (séparés par des virgules), jamais écrits dans le code. Vérifié côté serveur sur
// chaque page et route d'administration : elles lisent toutes les organisations avec le client admin.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseAdminUserIds(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((id) => id.trim().toLowerCase())
      .filter((id) => UUID_RE.test(id))
  );
}

export function isPlatformAdmin(userId: string | null | undefined, raw: string | undefined = process.env.ADMIN_USER_IDS): boolean {
  if (!userId) return false;
  return parseAdminUserIds(raw).has(userId.toLowerCase());
}
