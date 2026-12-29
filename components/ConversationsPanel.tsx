'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, Input, Select } from '@/components/ui/Card';
import { SkeletonBlock } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ListSelectionBar, ShowMore, useListTools } from '@/components/ListTools';
import {
  CONVERSATIONS_LIST_MAX,
  filterConversations,
  listPeople,
  NO_CONVERSATION_FILTER,
  personKey,
  type ConversationFilters,
} from '@/lib/chat/conversationFilters';
import { postBatch, runInBatches } from '@/lib/lists/batches';

interface AdminConversationSummary {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string | null;
  identity: { type: 'user'; userId: string } | { type: 'visitor'; visitorId: string };
  files: { id: string; filename: string }[];
  contact: string | null;
  deletedAt?: string | null;
}

interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  sources: string[] | null;
  feedback?: 1 | -1 | null;
  attachment?: { id: string; filename: string } | null;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Paris',
  });
}

/** Inline accordion detail for one row: own state, fetched on mount, so each re-expand refetches (unmounted on collapse). */
function ConversationDetail({ chatbotId, conversationId }: { chatbotId: string; conversationId: string }) {
  const [messages, setMessages] = useState<ConversationMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await fetch(
        `/api/chatbots/${chatbotId}/conversations?conversationId=${conversationId}`
      ).catch(() => null);
      if (cancelled) return;
      if (!res?.ok) {
        setError("Impossible de charger cette conversation.");
        return;
      }
      const body = await res.json().catch(() => null);
      if (cancelled) return;
      setMessages(Array.isArray(body?.messages) ? body.messages : []);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [chatbotId, conversationId]);

  if (error) return <p className="px-5 py-3 text-sm text-danger-600">{error}</p>;
  if (!messages) {
    return (
      <div className="space-y-3 bg-slate-50 px-5 py-4" role="status" aria-label="Chargement">
        <SkeletonBlock className="ml-auto h-10 w-2/3" />
        <SkeletonBlock className="h-16 w-3/4" />
      </div>
    );
  }
  if (messages.length === 0) {
    return <p className="px-5 py-3 text-sm text-slate-600">Aucun message.</p>;
  }

  return (
    <div className="space-y-3 bg-slate-50 px-5 py-4">
      {messages.map((m, i) => (
        <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
          <div
            className={`max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
              m.role === 'user' ? 'bg-slate-200 text-slate-900' : 'border border-slate-200 bg-white text-slate-900'
            }`}
          >
            {m.attachment ? `Pièce jointe : ${m.attachment.filename}` : m.content}
            {m.sources && m.sources.length > 0 && (
              <div className="mt-1.5 border-t border-slate-300/60 pt-1 text-xs text-slate-500">
                Sources : {m.sources.join(', ')}
              </div>
            )}
            {m.role === 'assistant' && m.feedback && (
              <div
                className={`mt-1.5 border-t border-slate-300/60 pt-1 text-xs font-medium ${
                  m.feedback === 1 ? 'text-success-700' : 'text-brass-700'
                }`}
              >
                {m.feedback === 1 ? 'Jugée utile par le visiteur' : 'Jugée pas utile par le visiteur'}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// Liste d'administration des conversations (roadmap.md item 20-B) : corbeille
// réversible 30 jours (roadmap V2 P6.7), sélection multiple, filtres et
// affichage par pages (P6.8). La suppression définitive reste possible pour
// une demande d'effacement RGPD.
type View = 'active' | 'trash';
// Au-delà, une confirmation avant la corbeille : une page entière partie d'un clic se remarque trop tard.
const CONFIRM_TRASH_FROM = 10;

function plural(n: number, word: string): string {
  return `${n.toLocaleString('fr-FR')} ${word}${n > 1 ? 's' : ''}`;
}

export default function ConversationsPanel({
  chatbotId,
  organizationId,
  initialConversations,
}: {
  chatbotId: string;
  organizationId: string;
  initialConversations: AdminConversationSummary[];
}) {
  const confirm = useConfirm();
  const router = useRouter();
  const [view, setView] = useState<View>('active');
  const [lists, setLists] = useState<Record<View, AdminConversationSummary[] | null>>({ active: initialConversations, trash: null });
  const [filters, setFilters] = useState<ConversationFilters>(NO_CONVERSATION_FILTER);
  const [memberEmails, setMemberEmails] = useState<ReadonlyMap<string, string>>(new Map());
  const [progress, setProgress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const conversations = lists[view];

  useEffect(() => {
    if (view !== 'trash' || lists.trash !== null) return;
    let cancelled = false;
    fetch(`/api/chatbots/${chatbotId}/conversations?trash=1`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!cancelled) setLists((prev) => ({ ...prev, trash: Array.isArray(body?.conversations) ? body.conversations : [] }));
      })
      .catch(() => !cancelled && setLists((prev) => ({ ...prev, trash: [] })));
    return () => {
      cancelled = true;
    };
  }, [view, lists.trash, chatbotId]);

  const hasTeam = (conversations ?? []).some((c) => c.identity.type === 'user');
  useEffect(() => {
    if (!hasTeam) return;
    let cancelled = false;
    fetch(`/api/organizations/${organizationId}/members`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { members?: { userId: string; email: string }[] } | null) => {
        if (!cancelled && Array.isArray(body?.members)) setMemberEmails(new Map(body.members.map((m) => [m.userId, m.email])));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hasTeam, organizationId]);

  const people = useMemo(() => listPeople(conversations ?? [], memberEmails), [conversations, memberEmails]);
  const labels = useMemo(() => new Map(people.map((p) => [p.key, p.label])), [people]);
  const filtered = useMemo(
    () => filterConversations(conversations ?? [], filters, labels, Date.now()),
    [conversations, filters, labels]
  );
  const filteredIds = useMemo(() => filtered.map((c) => c.id), [filtered]);
  const tools = useListTools(filteredIds, JSON.stringify([view, filters]));
  const visible = filtered.slice(0, tools.visibleIds.length);
  const isFiltered = JSON.stringify(filters) !== JSON.stringify(NO_CONVERSATION_FILTER);
  const visitors = people.filter((p) => p.type === 'visitor');
  const team = people.filter((p) => p.type === 'user');
  // Personne choisie dans une vue et absente de l'autre : gardée dans le menu, sinon il afficherait un autre nom.
  const missingPerson = filters.person.includes(':') && !labels.has(filters.person) ? filters.person : null;

  function patchFilters(patch: Partial<ConversationFilters>) {
    setFilters((prev) => ({ ...prev, ...patch }));
  }

  function switchView(next: View) {
    setView(next);
    setMessage(null);
    setExpandedId(null);
  }

  async function run(action: 'trash' | 'restore' | 'delete', ids: string[]) {
    if (ids.length === 0) return;
    if (action === 'trash' && ids.length >= CONFIRM_TRASH_FROM && !(await confirm({ title: `Mettre ${plural(ids.length, 'conversation')} à la corbeille ?`, message: 'Vous pourrez les restaurer pendant 30 jours.', confirmLabel: 'Mettre à la corbeille', tone: 'danger' }))) {
      return;
    }
    if (action === 'delete' && !(await confirm({ title: `Supprimer définitivement ${plural(ids.length, 'conversation')} ?`, message: 'Tous leurs messages seront effacés. Cette action est irréversible.', confirmLabel: 'Supprimer définitivement', tone: 'danger' }))) {
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await runInBatches(ids, (batch) => postBatch(`/api/chatbots/${chatbotId}/conversations`, { action, ids: batch }), {
      onProgress: (done, total) => done < total && setProgress(`${done.toLocaleString('fr-FR')} sur ${total.toLocaleString('fr-FR')}…`),
    });
    setBusy(false);
    setProgress(null);
    const moved = new Set(result.doneIds);
    const leaving = (lists[view] ?? []).filter((c) => moved.has(c.id));
    setLists((prev) => ({
      ...prev,
      [view]: (prev[view] ?? []).filter((c) => !moved.has(c.id)),
      // L'autre liste se recharge à la prochaine ouverture, sauf si elle est déjà chargée.
      ...(action === 'trash' && prev.trash ? { trash: [...leaving.map((c) => ({ ...c, deletedAt: new Date().toISOString() })), ...prev.trash] } : {}),
      ...(action === 'restore' && prev.active ? { active: [...leaving.map((c) => ({ ...c, deletedAt: null })), ...prev.active] } : {}),
    }));
    tools.clear();
    const count = result.count;
    const doneText =
      action === 'trash'
        ? `${plural(count, 'conversation')} mise${count > 1 ? 's' : ''} à la corbeille. Restaurable${count > 1 ? 's' : ''} pendant 30 jours.`
        : action === 'restore'
          ? `${plural(count, 'conversation')} restaurée${count > 1 ? 's' : ''}.`
          : `${plural(count, 'conversation')} supprimée${count > 1 ? 's' : ''} définitivement.`;
    setMessage(result.error ? { text: [count > 0 ? doneText : '', result.error].filter(Boolean).join(' '), error: true } : { text: doneText });
    router.refresh();
  }

  const selectedIds = tools.selectedIds;
  const nothing = busy || selectedIds.length === 0;
  const tabClass = (active: boolean) =>
    `min-h-9 rounded-lg px-3 text-sm transition-colors ${active ? 'bg-slate-900 font-semibold text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Affichage">
        <button type="button" aria-pressed={view === 'active'} onClick={() => switchView('active')} className={tabClass(view === 'active')}>
          Conversations
        </button>
        <button type="button" aria-pressed={view === 'trash'} onClick={() => switchView('trash')} className={tabClass(view === 'trash')}>
          Corbeille{lists.trash ? ` (${lists.trash.length})` : ''}
        </button>
      </div>

      {view === 'trash' && (
        <p className="text-sm text-slate-600">
          Les conversations restent 30 jours dans la corbeille, puis sont supprimées définitivement. Pour une demande d’effacement
          d’un visiteur (RGPD), utilisez « Supprimer définitivement ».
        </p>
      )}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,2fr)_minmax(12rem,1.4fr)_auto_auto]">
        <Input
          type="search"
          value={filters.query}
          onChange={(e) => patchFilters({ query: e.target.value })}
          placeholder="Rechercher : question, email, fichier…"
          aria-label="Rechercher une conversation"
        />
        <Select value={filters.person} onChange={(e) => patchFilters({ person: e.target.value })} aria-label="Filtrer par client">
          <option value="all">Tous les clients</option>
          <option value="visitor">Tous les visiteurs</option>
          <option value="user">Toute l’équipe</option>
          {missingPerson && <option value={missingPerson}>Personne choisie (0)</option>}
          {visitors.length > 0 && (
            <optgroup label="Un client">
              {visitors.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label} ({p.count})
                </option>
              ))}
            </optgroup>
          )}
          {team.length > 0 && (
            <optgroup label="Un membre de l’équipe">
              {team.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label} ({p.count})
                </option>
              ))}
            </optgroup>
          )}
        </Select>
        <Select value={filters.period} onChange={(e) => patchFilters({ period: e.target.value as ConversationFilters['period'] })} aria-label="Filtrer par date">
          <option value="all">Toutes les dates</option>
          <option value="1">Dernières 24 heures</option>
          <option value="7">7 derniers jours</option>
          <option value="30">30 derniers jours</option>
          <option value="old30">Plus de 30 jours</option>
          <option value="old60">Plus de 60 jours</option>
        </Select>
        <Select value={filters.content} onChange={(e) => patchFilters({ content: e.target.value as ConversationFilters['content'] })} aria-label="Filtrer par contenu">
          <option value="all">Tous les contenus</option>
          <option value="contact">Coordonnées laissées</option>
          <option value="files">Avec un fichier</option>
          <option value="empty">Sans message</option>
        </Select>
      </div>
      {isFiltered && (
        <button type="button" onClick={() => setFilters(NO_CONVERSATION_FILTER)} className="min-h-9 text-sm font-medium text-brand-700 hover:text-brand-800">
          Effacer les filtres
        </button>
      )}
      {(conversations?.length ?? 0) >= CONVERSATIONS_LIST_MAX && (
        <p className="text-sm text-slate-600">Seules les {CONVERSATIONS_LIST_MAX.toLocaleString('fr-FR')} plus récentes sont chargées : les suivantes apparaissent quand vous en supprimez.</p>
      )}

      {message && <p className={`text-sm ${message.error ? 'text-danger-600' : 'text-success-700'}`}>{message.text}</p>}

      {conversations === null ? (
        <Card className="space-y-3 p-5" role="status" aria-label="Chargement">
          <SkeletonBlock className="h-5 w-2/3" />
          <SkeletonBlock className="h-5 w-1/2" />
          <SkeletonBlock className="h-5 w-3/5" />
        </Card>
      ) : conversations.length === 0 ? (
        <Card className="border-dashed border-slate-300 px-5 py-10 text-center text-sm text-slate-600">
          {view === 'trash' ? 'La corbeille est vide.' : 'Aucune conversation pour l’instant.'}
        </Card>
      ) : (
        <Card className="divide-y divide-slate-200 overflow-hidden">
          <ListSelectionBar tools={tools} matchingIds={filteredIds} noun="conversation" busy={busy}>
            {view === 'active' ? (
              <Button size="sm" variant="danger" disabled={nothing} onClick={() => run('trash', selectedIds)}>
                {progress ?? 'Supprimer la sélection'}
              </Button>
            ) : (
              <>
                <Button size="sm" variant="secondary" disabled={nothing} onClick={() => run('restore', selectedIds)}>
                  {progress ?? 'Restaurer'}
                </Button>
                <Button size="sm" variant="danger" disabled={nothing} onClick={() => run('delete', selectedIds)}>
                  Supprimer définitivement
                </Button>
              </>
            )}
          </ListSelectionBar>

          {visible.map((c) => {
            const isExpanded = expandedId === c.id;
            const person = personKey(c.identity);
            return (
              <div key={c.id}>
                <div className="flex items-center justify-between gap-4 px-5 py-4 text-sm">
                  <input
                    type="checkbox"
                    checked={tools.isSelected(c.id)}
                    disabled={busy}
                    onChange={() => tools.toggle(c.id)}
                    className="h-5 w-5 flex-shrink-0 rounded border-slate-500"
                    aria-label={`Sélectionner « ${c.title ?? 'Sans message'} »`}
                  />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : c.id)}
                      aria-expanded={isExpanded}
                      className="flex w-full min-w-0 items-start gap-2 text-left"
                    >
                      <svg
                        className={`mt-1 h-3.5 w-3.5 flex-shrink-0 text-slate-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        viewBox="0 0 20 20"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          fillRule="evenodd"
                          d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                          clipRule="evenodd"
                        />
                      </svg>
                      <span className="line-clamp-2 min-w-0 break-words font-medium text-slate-900 sm:line-clamp-1">
                        {c.title ?? <span className="italic text-slate-500">Sans message</span>}
                      </span>
                    </button>
                    <p className="ml-[1.375rem] mt-0.5 text-xs text-slate-500">
                      {formatDate(c.updatedAt)} ·{' '}
                      <button
                        type="button"
                        onClick={() => patchFilters({ person })}
                        title="Voir seulement ses conversations"
                        className={`max-w-full truncate rounded px-1.5 py-0.5 align-bottom hover:underline ${c.identity.type === 'user' ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-700'}`}
                      >
                        {labels.get(person)}
                      </button>
                      {c.deletedAt && <> · mise à la corbeille le {formatDate(c.deletedAt)}</>}
                    </p>
                    {c.files.length > 0 && (
                      <ul className="ml-[1.375rem] mt-1.5 space-y-0.5">
                        {c.files.map((f) => (
                          <li key={f.id} className="truncate text-xs">
                            <a href={`/api/chatbots/${chatbotId}/conversations/files/${f.id}`} className="text-brand-700 underline hover:text-brand-800">
                              {f.filename}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="flex flex-shrink-0 gap-2">
                    {view === 'active' ? (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => run('trash', [c.id])}>
                        Supprimer
                      </Button>
                    ) : (
                      <>
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => run('restore', [c.id])}>
                          Restaurer
                        </Button>
                        <Button size="sm" variant="danger" disabled={busy} onClick={() => run('delete', [c.id])}>
                          Supprimer définitivement
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {isExpanded && <ConversationDetail chatbotId={chatbotId} conversationId={c.id} />}
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="px-5 py-10 text-center text-sm text-slate-500">Aucune conversation ne correspond à ces filtres.</div>
          )}
          <ShowMore tools={tools} total={filtered.length} />
        </Card>
      )}
    </div>
  );
}
