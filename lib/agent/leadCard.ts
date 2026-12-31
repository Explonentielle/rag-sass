import { contactDetailsIn } from '@/lib/agent/toolGuards';

// Fiche prospect remplie par l'équipe (roadmap V2 P6.38) ; sans dépendance serveur, partagée avec le formulaire.

export const LEAD_STATUSES = ['nouveau', 'contacte', 'client', 'sans_suite'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Prospects suivis par l'équipe : gardés quand leur conversation arrive au bout de ses 90 jours. */
export const KEPT_STATUSES: LeadStatus[] = ['contacte', 'client'];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  nouveau: 'À contacter',
  contacte: 'Contacté',
  client: 'Client',
  sans_suite: 'Sans suite',
};

export interface LeadCard {
  name: string;
  company: string;
  email: string;
  phone: string;
  note: string;
}

export const CARD_LIMITS: Record<keyof LeadCard, number> = { name: 120, company: 120, email: 254, phone: 40, note: 4000 };
const CARD_KEYS = Object.keys(CARD_LIMITS) as (keyof LeadCard)[];

export function isLeadStatus(value: unknown): value is LeadStatus {
  return LEAD_STATUSES.some((s) => s === value);
}

/** Fiche jamais remplie : email et téléphone repris de ce que le visiteur a écrit. */
export function cardFromContact(contact: string): LeadCard {
  const details = contactDetailsIn(contact);
  return {
    name: '',
    company: '',
    email: details.find((d) => d.includes('@')) ?? '',
    phone: details.find((d) => !d.includes('@')) ?? '',
    note: '',
  };
}

/** Fiche enregistrée, relue après déchiffrement ; null si elle est absente ou illisible. */
export function readCard(json: string | null | undefined): LeadCard | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Record<string, unknown> | null;
    if (typeof raw !== 'object' || raw === null) return null;
    return Object.fromEntries(CARD_KEYS.map((k) => [k, typeof raw[k] === 'string' ? raw[k] : ''])) as unknown as LeadCard;
  } catch {
    return null;
  }
}

export function validateCard(raw: unknown): { ok: true; card: LeadCard } | { ok: false; error: string } {
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'Fiche invalide.' };
  const values = raw as Record<string, unknown>;
  const card = {} as LeadCard;
  for (const key of CARD_KEYS) {
    const value = values[key] ?? '';
    if (typeof value !== 'string') return { ok: false, error: 'Fiche invalide.' };
    card[key] = value.trim();
    if (card[key].length > CARD_LIMITS[key]) return { ok: false, error: `${CARD_LIMITS[key].toLocaleString('fr-FR')} caractères au plus par champ de ce type.` };
  }
  if (card.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(card.email)) return { ok: false, error: 'L’adresse email n’est pas valide.' };
  if (card.phone && card.phone.replace(/\D/g, '').length < 6) return { ok: false, error: 'Le numéro de téléphone est trop court.' };
  return { ok: true, card };
}
