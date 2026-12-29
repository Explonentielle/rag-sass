// Démo « Décrivez votre métier » (roadmap V2 P2.5) : limites, sûres côté navigateur.
export const DEMO_DESCRIPTION_MIN = 15;
export const DEMO_DESCRIPTION_MAX = 1000;
/** Créations par adresse IP et par jour, puis pour tout le site : chacune coûte des appels au modèle. */
export const DEMO_PER_IP_PER_DAY = 3;
export const DEMO_PER_DAY = 40;
export const DEMO_DICTATIONS_PER_IP_PER_DAY = 6;
export const DEMO_DICTATIONS_PER_DAY = 120;
export const DEMO_DICTATION_MS = 60_000;
/** Âge à partir duquel le nettoyage de nuit efface une démo : elle vit donc 48 heures au plus. */
export const DEMO_LIFETIME_HOURS = 24;
// Email vérifié avant la création (roadmap V2 P6.41). Le total des codes borne aussi les envois chez Resend, partagés avec les alertes des clients.
export const DEMO_CODE_LENGTH = 6;
export const DEMO_CODE_MINUTES = 15;
export const DEMO_CODE_ATTEMPTS = 6;
export const DEMO_CODES_PER_IP_PER_DAY = 6;
export const DEMO_CODES_PER_EMAIL_PER_DAY = 4;
export const DEMO_CODES_PER_DAY = 60;
export const DEMO_PER_EMAIL_PER_DAY = 3;
export const DEMO_PASS_HOURS = 24;
