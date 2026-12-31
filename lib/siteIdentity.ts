// Coordonnées de l'éditeur et adresse de l'application, montrées sur les pages publiques : à changer ici seulement.

export const CONTACT_EMAIL = 'adv.dev.france@gmail.com';
export const CONTACT_PHONE = '07 44 84 79 92';

/** Adresse publique de l'application : variable APP_URL, sinon l'adresse Vercel tant qu'il n'y a pas de nom de domaine (P0.2). */
export const SITE_URL = process.env.APP_URL?.replace(/\/$/, '') || 'https://rag-sass-seven.vercel.app';

const INTERNATIONAL = `33${CONTACT_PHONE.replace(/\D/g, '').slice(1)}`;
export const CONTACT_PHONE_HREF = `tel:+${INTERNATIONAL}`;
export const CONTACT_WHATSAPP = `https://wa.me/${INTERNATIONAL}`;
