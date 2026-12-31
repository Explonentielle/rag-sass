import type { Lead } from '@/lib/agent/leadRecords';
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
}

export function toLeadItem(lead: Lead, chatbotId: string): LeadItem {
  return {
    id: lead.id,
    chatbotId,
    level: lead.kind === 'callback' ? 'callback' : (lead.score ?? 'froid'),
    reachable: lead.kind === 'callback' || hasContactDetails(lead.contact),
    summary: lead.summary,
    contact: lead.contact,
    createdAt: lead.createdAt,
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
