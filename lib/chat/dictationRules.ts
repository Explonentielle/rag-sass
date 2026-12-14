// Limites de la dictée vocale des visiteurs (roadmap V2 P6.10). Sûr côté navigateur :
// le widget arrête l'enregistrement à la durée maximale, la route publique refuse au-delà.

/** Durée maximale d'une dictée de visiteur : une question, pas un message vocal. */
export const MAX_VISITOR_DICTATION_SECONDS = 60;

/** Débit fixé à l'enregistrement : une minute tient alors en ~250 Ko. */
export const VISITOR_DICTATION_BITRATE = 32_000;

// Marge large au-dessus d'une minute à ce débit : un navigateur qui ignore le débit demandé reste accepté.
export const MAX_VISITOR_DICTATION_BYTES = 2 * 1024 * 1024;

/** Dictées par visiteur et par jour, sur un même assistant. */
export const VISITOR_DAILY_DICTATION_LIMIT = 20;
