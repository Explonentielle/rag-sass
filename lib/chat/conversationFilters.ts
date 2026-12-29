// Filtres de la liste des conversations du tableau de bord, sans dépendance serveur : lus aussi par le navigateur.

/** Conversations lues au plus, les plus récentes d'abord. */
export const CONVERSATIONS_LIST_MAX = 5000;

export type ConversationPerson = { type: 'user'; userId: string } | { type: 'visitor'; visitorId: string };

export interface FilterableConversation {
  id: string;
  updatedAt: string;
  title: string | null;
  identity: ConversationPerson;
  files: { filename: string }[];
  /** Coordonnées laissées par le visiteur dans cette conversation. */
  contact: string | null;
}

export type PeriodFilter = 'all' | '1' | '7' | '30' | 'old30' | 'old60';
export type ContentFilter = 'all' | 'contact' | 'files' | 'empty';

export interface ConversationFilters {
  query: string;
  /** « all », « visitor », « user », ou une personne (`personKey`). */
  person: string;
  period: PeriodFilter;
  content: ContentFilter;
}

export const NO_CONVERSATION_FILTER: ConversationFilters = { query: '', person: 'all', period: 'all', content: 'all' };

const DAY_MS = 86_400_000;

export function personKey(person: ConversationPerson): string {
  return person.type === 'user' ? `user:${person.userId}` : `visitor:${person.visitorId}`;
}

function matchesPeriod(updatedAt: string, period: PeriodFilter, now: number): boolean {
  if (period === 'all') return true;
  const age = now - new Date(updatedAt).getTime();
  return period.startsWith('old') ? age > Number(period.slice(3)) * DAY_MS : age <= Number(period) * DAY_MS;
}

export function filterConversations<T extends FilterableConversation>(
  conversations: readonly T[],
  filters: ConversationFilters,
  labels: ReadonlyMap<string, string>,
  now: number
): T[] {
  const q = filters.query.trim().toLowerCase();
  return conversations.filter((c) => {
    const key = personKey(c.identity);
    if (filters.person !== 'all' && filters.person !== c.identity.type && filters.person !== key) return false;
    if (!matchesPeriod(c.updatedAt, filters.period, now)) return false;
    if (filters.content === 'contact' && !c.contact) return false;
    if (filters.content === 'files' && c.files.length === 0) return false;
    if (filters.content === 'empty' && c.title !== null) return false;
    return !q || [c.title, c.contact, key, labels.get(key), ...c.files.map((f) => f.filename)].some((text) => text?.toLowerCase().includes(q));
  });
}

export interface PersonOption {
  key: string;
  type: ConversationPerson['type'];
  label: string;
  count: number;
}

/** Interlocuteurs de la liste, les plus actifs d'abord ; un visiteur qui a laissé ses coordonnées est nommé par elles. */
export function listPeople(conversations: readonly FilterableConversation[], memberEmails: ReadonlyMap<string, string>): PersonOption[] {
  const people = new Map<string, PersonOption & { contact: string | null }>();
  for (const c of conversations) {
    const key = personKey(c.identity);
    const known = people.get(key);
    if (known) {
      known.count += 1;
      known.contact ??= c.contact;
    } else {
      people.set(key, { key, type: c.identity.type, label: '', count: 1, contact: c.contact });
    }
  }
  return [...people.values()]
    .map(({ contact, ...person }) => {
      const id = person.key.slice(person.key.indexOf(':') + 1);
      const label = person.type === 'user' ? (memberEmails.get(id) ?? `Équipe ${id.slice(0, 8)}`) : contact ? contact.slice(0, 60) : `Visiteur ${id.slice(0, 8)}`;
      return { ...person, label };
    })
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'));
}
