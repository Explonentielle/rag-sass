// Règles du formulaire d'inscription par email, partagées avec le tableau de bord (roadmap V2 P6.19, P6.20).
// Sans dépendance serveur : la page d'inscription (composant du navigateur) l'importe.

/** Même borne que le champ « Nom de l'organisation » des paramètres (components/OrgSettingsForm.tsx). */
export const ORG_NAME_MAX_LENGTH = 120;

/** Clé des métadonnées de l'utilisateur qui garde le nom saisi tant que l'organisation n'est pas créée. */
export const PENDING_ORG_NAME_KEY = 'pending_org_name';

export const PASSWORD_MISMATCH_MESSAGE = 'Les deux mots de passe ne correspondent pas.';
export const ORG_NAME_REQUIRED_MESSAGE = "Indiquez le nom de l'entreprise.";
export const ORG_NAME_TOO_LONG_MESSAGE = `Le nom de l'entreprise ne doit pas dépasser ${ORG_NAME_MAX_LENGTH} caractères.`;

/** Nom d'organisation nettoyé (espaces de bord retirés), ou null s'il est vide, trop long ou n'est pas un texte. */
export function normalizeOrgName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim();
  if (!name || name.length > ORG_NAME_MAX_LENGTH) return null;
  return name;
}

/** Première erreur du formulaire d'inscription par email, ou null s'il peut partir. */
export function signupFormError(fields: { orgName: string; password: string; confirmPassword: string }): string | null {
  const name = fields.orgName.trim();
  if (!name) return ORG_NAME_REQUIRED_MESSAGE;
  if (name.length > ORG_NAME_MAX_LENGTH) return ORG_NAME_TOO_LONG_MESSAGE;
  if (fields.password !== fields.confirmPassword) return PASSWORD_MISMATCH_MESSAGE;
  return null;
}

/** Nom d'organisation gardé dans les métadonnées de l'utilisateur à l'inscription, s'il est encore valide. */
export function pendingOrgName(metadata: Record<string, unknown> | null | undefined): string | null {
  return normalizeOrgName(metadata?.[PENDING_ORG_NAME_KEY]);
}
