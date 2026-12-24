'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, Input, Select } from '@/components/ui/Card';
import { SkeletonBlock } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { DEFAULT_LIST_PAGE_SIZE, LIST_PAGE_SIZES } from '@/lib/documents/listView';

interface AdminConversationSummary {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string | null;
  identity: { type: 'user'; userId: string } | { type: 'visitor'; visitorId: string };
  files: { id: string; filename: string }[];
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
const BULK_MAX = 200;
type View = 'active' | 'trash';
type Who = 'all' | 'visitor' | 'user';
type Period = 'all' | '7' | '30';

function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

export default function ConversationsPanel({
  chatbotId,
  initialConversations,
}: {
  chatbotId: string;
  initialConversations: AdminConversationSummary[];
}) {
  const confirm = useConfirm();
  const router = useRouter();
  const [view, setView] = useState<View>('active');
  const [lists, setLists] = useState<Record<View, AdminConversationSummary[] | null>>({ active: initialConversations, trash: null });
  const [query, setQuery] = useState('');
  const [who, setWho] = useState<Who>('all');
  const [period, setPeriod] = useState<Period>('all');
  // Taille des tranches affichées : 25 par défaut, comme toutes les listes (2026-12-24).
  const [pageSize, setPageSize] = useState<number>(DEFAULT_LIST_PAGE_SIZE);
  const [shown, setShown] = useState<number>(DEFAULT_LIST_PAGE_SIZE);
  const [selected, setSelected] = useState<Set<string>>(new Set());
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const since = period === 'all' ? 0 : Date.now() - Number(period) * 86_400_000;
    return (conversations ?? []).filter((c) => {
      const identityValue = c.identity.type === 'user' ? c.identity.userId : c.identity.visitorId;
      if (who !== 'all' && c.identity.type !== who) return false;
      if (since && new Date(c.updatedAt).getTime() < since) return false;
      return !q || (c.title ?? '').toLowerCase().includes(q) || identityValue.toLowerCase().includes(q);
    });
  }, [conversations, query, who, period]);

  const visible = filtered.slice(0, shown);
  const allVisibleSelected = visible.length > 0 && visible.every((c) => selected.has(c.id));

  function switchView(next: View) {
    setView(next);
    setSelected(new Set());
    setShown(pageSize);
    setMessage(null);
    setExpandedId(null);
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const c of visible) {
        if (allVisibleSelected) next.delete(c.id);
        else next.add(c.id);
      }
      return next;
    });
  }

  async function run(action: 'trash' | 'restore' | 'delete', ids: string[]) {
    if (ids.length === 0) return;
    if (ids.length > BULK_MAX) {
      setMessage({ text: `${BULK_MAX} conversations au plus par action : réduisez la sélection.`, error: true });
      return;
    }
    if (action === 'delete' && !(await confirm({ title: `Supprimer définitivement ${plural(ids.length, 'conversation')} ?`, message: 'Tous leurs messages seront effacés. Cette action est irréversible.', confirmLabel: 'Supprimer définitivement', tone: 'danger' }))) {
      return;
    }
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/chatbots/${chatbotId}/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ids }),
    }).catch(() => null);
    const body = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) {
      setMessage({ text: body?.error || 'L’action a échoué.', error: true });
      return;
    }
    const moved = new Set(ids);
    const leaving = (lists[view] ?? []).filter((c) => moved.has(c.id));
    setLists((prev) => ({
      ...prev,
      [view]: (prev[view] ?? []).filter((c) => !moved.has(c.id)),
      // L'autre liste se recharge à la prochaine ouverture, sauf si elle est déjà chargée.
      ...(action === 'trash' && prev.trash ? { trash: [...leaving.map((c) => ({ ...c, deletedAt: new Date().toISOString() })), ...prev.trash] } : {}),
      ...(action === 'restore' && prev.active ? { active: [...leaving.map((c) => ({ ...c, deletedAt: null })), ...prev.active] } : {}),
    }));
    setSelected(new Set());
    const count = body?.count ?? ids.length;
    setMessage({
      text:
        action === 'trash'
          ? `${plural(count, 'conversation')} mise${count > 1 ? 's' : ''} à la corbeille. Restaurable pendant 30 jours.`
          : action === 'restore'
            ? `${plural(count, 'conversation')} restaurée${count > 1 ? 's' : ''}.`
            : `${plural(count, 'conversation')} supprimée${count > 1 ? 's' : ''} définitivement.`,
    });
    router.refresh();
  }

  const selectedIds = [...selected];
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

      <div className="flex flex-wrap gap-2">
        <div className="min-w-[14rem] flex-1">
          <Input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(pageSize);
            }}
            placeholder="Rechercher par titre ou identifiant…"
            aria-label="Rechercher une conversation"
          />
        </div>
        <Select value={who} onChange={(e) => setWho(e.target.value as Who)} className="shrink-0" aria-label="Filtrer par interlocuteur">
          <option value="all">Tous</option>
          <option value="visitor">Visiteurs</option>
          <option value="user">Équipe</option>
        </Select>
        <Select value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="shrink-0" aria-label="Filtrer par date">
          <option value="all">Toutes les dates</option>
          <option value="7">7 derniers jours</option>
          <option value="30">30 derniers jours</option>
        </Select>
      </div>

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
          <div className={`flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm ${selected.size > 0 ? 'bg-brand-50 text-brand-700' : 'bg-slate-50 text-slate-600'}`}>
            <label className="flex min-h-9 items-center gap-2">
              <input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} className="h-5 w-5 rounded border-slate-500" />
              Tout sélectionner ({visible.length} affichée{visible.length > 1 ? 's' : ''})
            </label>
            <span className="text-slate-500">
              {plural(filtered.length, 'conversation')}
              {selected.size > 0 && ` · ${selected.size} sélectionnée${selected.size > 1 ? 's' : ''}`}
            </span>
            {selected.size > 0 && (
              <div className="ml-auto flex flex-wrap gap-2">
                {view === 'active' ? (
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => run('trash', selectedIds)}>
                    Mettre à la corbeille ({selected.size})
                  </Button>
                ) : (
                  <>
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => run('restore', selectedIds)}>
                      Restaurer ({selected.size})
                    </Button>
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => run('delete', selectedIds)}>
                      Supprimer définitivement ({selected.size})
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>

          {visible.map((c) => {
            const isExpanded = expandedId === c.id;
            return (
              <div key={c.id}>
                <div className="flex items-center justify-between gap-4 px-5 py-4 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.has(c.id)}
                    onChange={() => toggle(c.id)}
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
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">
                          {c.title ?? <span className="italic text-slate-500">Sans message</span>}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatDate(c.updatedAt)} ·{' '}
                          {c.identity.type === 'user' ? (
                            <span className="rounded bg-brand-50 px-1.5 py-0.5 text-brand-700">Équipe</span>
                          ) : (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">Visiteur {c.identity.visitorId.slice(0, 8)}</span>
                          )}
                          {c.deletedAt && <> · mise à la corbeille le {formatDate(c.deletedAt)}</>}
                        </p>
                      </div>
                    </button>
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
                        Corbeille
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
          {filtered.length > DEFAULT_LIST_PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="flex flex-wrap items-center gap-1 text-sm text-slate-600" role="group" aria-label="Nombre de conversations par page">
                <span className="mr-1">Afficher</span>
                {LIST_PAGE_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={size === pageSize}
                    onClick={() => {
                      setPageSize(size);
                      setShown(size);
                    }}
                    className={`rounded-md px-2 py-0.5 ${size === pageSize ? 'bg-slate-900 font-medium text-white' : 'hover:bg-slate-100'}`}
                  >
                    {size}
                  </button>
                ))}
                <span className="ml-1">à la fois</span>
              </div>
              {filtered.length > shown && (
                <Button size="sm" variant="secondary" onClick={() => setShown((n) => n + pageSize)}>
                  Afficher {Math.min(pageSize, filtered.length - shown)} de plus ({filtered.length - shown} restantes)
                </Button>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
