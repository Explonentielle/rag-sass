import type { Lead } from '@/lib/agent/leadRecords';
import type { LeadStatus } from '@/lib/agent/leadCard';
import { hasContactDetails } from '@/lib/agent/toolGuards';

/** Prospect tel que les listes l'affichent (onglet d'un corpus et page Prospects). */
export interface LeadItem {
  id: string;
  chatbotId: string;
  /** « Rappel demandé », ou l'intérêt évalué. */
  level: 'callback' | 'chaud' | 'tiede' | 'froid';
  /** Coordonnées laissées, ou rappel demandé (roadmap V2 P6.33). */
  reachable: boolean;
  summary: string;
  contact: string;
  createdAt: string;
  /** Nom saisi dans la fiche, vide sinon. */
  name: string;
  status: LeadStatus;
  hasConversation: boolean;
}

/** Étiquette seulement pour ce qui change l'ordre des rappels : tiède et froid n'aidaient à rien (17 tièdes sur 29, aucun joignable, 2026-12-31). */
export const LEVELS: Partial<Record<LeadItem['level'], { label: string; className: string }>> = {
  callback: { label: 'Rappel demandé', className: 'border-brand-200 bg-brand-50 text-brand-700' },
  chaud: { label: 'Prioritaire', className: 'border-success-200 bg-success-50 text-success-700' },
};

/** Quelqu'un à rappeler : joignable, et pas encore contacté. */
export function isToContact(item: Pick<LeadItem, 'reachable' | 'status'>): boolean {
  return item.reachable && item.status === 'nouveau';
}

export function toLeadItem(lead: Lead, chatbotId: string): LeadItem {
  const { card } = lead;
  const written = card ? [card.email, card.phone].filter(Boolean).join(', ') : '';
  return {
    id: lead.id,
    chatbotId,
    level: lead.kind === 'callback' ? 'callback' : (lead.score ?? 'froid'),
    reachable: lead.kind === 'callback' || written !== '' || hasContactDetails(lead.contact),
    summary: lead.summary,
    contact: written || lead.contact,
    createdAt: lead.createdAt,
    name: card ? [card.name, card.company].filter(Boolean).join(', ') : '',
    status: lead.status,
    hasConversation: lead.conversationId !== null,
  };
}

/** Sélection répartie par corpus : la route de suppression travaille sur un corpus à la fois. */
export function idsByCorpus(items: Pick<LeadItem, 'id' | 'chatbotId'>[], ids: string[]): [string, string[]][] {
  const corpusOf = new Map(items.map((i) => [i.id, i.chatbotId]));
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const corpus = corpusOf.get(id);
    if (corpus) groups.set(corpus, [...(groups.get(corpus) ?? []), id]);
  }
  return [...groups];
}
