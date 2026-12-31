'use client';

import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Card';
import { validateVisitorFile, VISITOR_FILE_ACCEPT } from '@/lib/chat/visitorFileRules';
import type { WidgetAppearance } from '@/lib/chat/widgetAppearance';
import { GENERIC_ERROR_MESSAGE, describeFailedResponse } from '@/lib/userErrors';
import { RecordingIcon } from '@/components/taskIcons';
import AnswerTimingsPanel from '@/components/AnswerTimingsPanel';
import VoiceRecordingStatus from '@/components/VoiceRecordingStatus';

function PaperclipIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
    </svg>
  );
}
function MicIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a3 3 0 00-3 3v6a3 3 0 006 0V5a3 3 0 00-3-3z" />
      <path d="M19 10v1a7 7 0 01-14 0v-1" />
      <line x1="12" y1="18" x2="12" y2="22" />
    </svg>
  );
}
function SpeakerIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11 5 6 9H2v6h4l5 4V5z" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7" />
      <path d="M19.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}
function ThumbIcon({ className, down }: { className?: string; down?: boolean }) {
  return (
    <svg
      className={className}
      style={down ? { transform: 'rotate(180deg)' } : undefined}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 10v12" />
      <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </svg>
  );
}
import { LOADING_MESSAGE_INTERVAL_MS, describeLoadingStep, resolveLoadingMessages } from '@/lib/chat/loadingMessages';
import { splitChatTables } from '@/lib/documents/markdownBlocks';
import ProductCards from '@/components/ProductCards';
import { reportProductClick } from '@/lib/chat/productClick';
import AssistantMarkdown, { MARKDOWN_COMPONENTS } from '@/components/chat/AssistantMarkdown';
import AiDisclosure from '@/components/chat/AiDisclosure';
import { applyAnswerEvent, readSseStream, updateLastMessage, type StreamedAnswer } from '@/lib/chat/chatStream';
import { getOrCreateVisitorId } from '@/lib/chat/visitorId';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { readableTextOn } from '@/lib/chat/widgetAppearance';
import { MAX_VISITOR_DICTATION_SECONDS, VISITOR_DICTATION_BITRATE } from '@/lib/chat/dictationRules';
import { LiveDictationRefused, startLiveDictation, type LiveDictation } from '@/lib/chat/liveDictation';
import { pickSpeechVoice } from '@/lib/chat/speechVoice';
import { shouldResumeConversation } from '@/lib/chat/conversationResume';

// Nettoyage sommaire avant lecture à voix haute (docs/roadmap.md item 65) :
// la synthèse vocale lirait sinon les symboles Markdown tels quels
// (« étoile étoile » pour **gras**). Pas un vrai parseur, juste de quoi
// rendre la lecture naturelle pour les cas courants d'une réponse de chat.
function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*]\s+/gm, '')
    .replace(/[*_`#]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

interface Message extends StreamedAnswer {
  role: 'user' | 'assistant';
  /** Set when this user message is a file the visitor sent (item 48). */
  attachment?: { id: string; filename: string } | null;
}

interface ConversationSummary {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string | null;
}

const TITLE_MAX_CHARS = 42;

function conversationTitle(c: ConversationSummary): string {
  if (!c.title) return 'Nouvelle conversation';
  return c.title.length > TITLE_MAX_CHARS ? `${c.title.slice(0, TITLE_MAX_CHARS)}…` : c.title;
}

function conversationDate(c: ConversationSummary): string {
  return new Date(c.updatedAt).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Custom dropdown — a native <select>'s popup can't be styled to match the
 * rest of the UI (it renders with OS chrome). */
function ConversationSwitcher({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
  disabled,
}: {
  conversations: ConversationSummary[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const active = conversations.find((c) => c.id === activeId) ?? null;

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className="flex max-w-full items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
      >
        <span className="truncate">{active ? conversationTitle(active) : 'Nouvelle conversation'}</span>
        <svg
          className={`h-3 w-3 flex-shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-10 mt-1 max-h-72 w-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-float">
          <button
            type="button"
            onClick={() => {
              onNew();
              setOpen(false);
            }}
            className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-sm font-medium text-brand-700 hover:bg-slate-50"
          >
            + Nouvelle conversation
          </button>
          {conversations.length > 0 && <div className="my-1 border-t border-slate-100" />}
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex w-full items-center gap-1 px-1.5 py-1 text-left text-sm hover:bg-slate-50 ${
                c.id === activeId ? 'bg-slate-50' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelect(c.id);
                  setOpen(false);
                }}
                className={`min-w-0 flex-1 rounded px-1.5 py-1 text-left ${
                  c.id === activeId ? 'font-medium text-slate-900' : 'text-slate-600'
                }`}
              >
                <div className="truncate">{conversationTitle(c)}</div>
                <div className="text-xs text-slate-500">{conversationDate(c)}</div>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(c.id);
                }}
                title="Supprimer cette conversation"
                aria-label="Supprimer cette conversation"
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-danger-50 hover:text-danger-600 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
              >
                <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden>
                  <path
                    fillRule="evenodd"
                    d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ChatWidget({
  chatbotId,
  apiEndpoint = '/api/chat',
  placeholder = 'Posez une question sur les documents de ce corpus.',
  className = 'rounded-2xl border border-slate-200',
  accentColor,
  loadingMessages,
  allowUploads,
  allowDictation,
  showLoadingSteps,
  showTimings,
  appearance,
  allowNewConversation,
  startFresh,
  emptyState,
  compact,
}: {
  chatbotId: string;
  apiEndpoint?: string;
  placeholder?: string;
  className?: string;
  // Pseudo white-label for embeds (docs/integration.md's
  // data-primary-color) — applied to the visitor's message bubbles and
  // the send button, same inline-style-override pattern as
  // EmbedBubbleWidget's bubble button. Already validated as a real hex
  // color by the caller (app/embed/[chatbotId]/page.tsx); not re-validated
  // here.
  accentColor?: string;
  // Custom rotation shown while an answer streams in (docs/roadmap.md item
  // 47) — falls back to lib/chat/loadingMessages.ts's defaults when omitted or
  // empty, same resolution the caller already applied server-side, applied
  // again here defensively in case a caller passes the raw DB column.
  loadingMessages?: string[];
  // Shows the file button (docs/roadmap.md item 48): public widget, and the
  // dashboard test of a public corpus (/api/chat/files). Display only: both
  // routes enforce the corpus setting server-side.
  allowUploads?: boolean;
  // Bouton micro du widget public (roadmap V2 P6.10). Affichage seulement :
  // /api/public-chat/transcribe vérifie le réglage de l'assistant.
  allowDictation?: boolean;
  // Show the real progress steps the chat routes stream (`status` events)
  // instead of rotating loadingMessages (docs/roadmap.md item 51). The
  // rotation still covers the moment before the first step arrives.
  showLoadingSteps?: boolean;
  // Durée de chaque étape sous la réponse (roadmap V2 P3.36) : onglet Tester seulement.
  showTimings?: boolean;
  // Name, logo, welcome message, suggested questions and the "Propulsé par"
  // mention (docs/roadmap.md item 60). Omitted = the plain widget.
  appearance?: WidgetAppearance;
  // Fenêtre étroite sur grand écran (page d'accueil) : marges réduites, fiches en tête de réponse sur toute la largeur, questions en pavés.
  compact?: boolean;
  // Bouton « Nouvelle conversation » dans la barre du widget public (accueil et /demos) : accueil et suggestions de nouveau.
  allowNewConversation?: boolean;
  // Ouvert depuis une relance de panier (roadmap V2 P6.36) : accueil et questions du panier, sans rouvrir la dernière conversation.
  startFresh?: boolean;
  // Affiché tant que la conversation est vide, avant les questions proposées (exemple du cube de l'accueil, roadmap V2 P6.40).
  emptyState?: React.ReactNode;
}) {
  const confirm = useConfirm();
  const accentText = accentColor ? readableTextOn(accentColor) : undefined;
  const isPublic = apiEndpoint === '/api/public-chat';
  const suggestedQuestions = appearance?.suggestedQuestions ?? [];
  const canUpload = !!allowUploads;
  const canDictate = !isPublic || !!allowDictation;
  const effectiveLoadingMessages = resolveLoadingMessages(loadingMessages);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);
  const [loadingStep, setLoadingStep] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  // Faux tant que l'historique n'est pas chargé : ni accueil vide ni suggestions avant de savoir s'il y a une conversation à reprendre.
  const [historyReady, setHistoryReady] = useState(false);
  // Read from localStorage in an effect, not a useState initializer — that
  // initializer also runs during server-side rendering, where localStorage
  // doesn't exist.
  const [visitorId, setVisitorId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceStream, setVoiceStream] = useState<MediaStream | null>(null);
  const [voiceStartedAt, setVoiceStartedAt] = useState(0);
  const messagesRef = useRef<HTMLDivElement>(null);
  const lastMessageRef = useRef<HTMLDivElement>(null);
  // Conversation chargée d'un bloc : défilement immédiat jusqu'en bas, sans parcourir l'historique.
  const instantScrollRef = useRef(false);
  const freshVisitorRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  // Dictée en direct (roadmap V2 P6.14) : session, micro, et texte déjà saisi avant de dicter.
  const [liveDictating, setLiveDictating] = useState(false);
  const liveRef = useRef<{ dictation: LiveDictation; stream: MediaStream; base: string } | null>(null);

  useEffect(
    () => () => {
      const live = liveRef.current;
      if (!live) return;
      void live.dictation.stop();
      live.stream.getTracks().forEach((track) => track.stop());
    },
    []
  );

  useEffect(() => {
    if (!isPublic) return;
    const visitor = getOrCreateVisitorId();
    freshVisitorRef.current = visitor.fresh;
    setVisitorId(visitor.id);
  }, [isPublic]);

  // Bug connu de Chrome : speechSynthesis s'arrête de lui-même au bout
  // d'une quinzaine de secondes sur un texte long, sauf si resume() est
  // rappelé régulièrement pendant la lecture.
  useEffect(() => {
    if (speakingIndex === null || typeof window === 'undefined' || !window.speechSynthesis) return;
    const interval = setInterval(() => window.speechSynthesis.resume(), 10_000);
    return () => clearInterval(interval);
  }, [speakingIndex]);

  // Rotates the loading message while an answer streams in (item 47) —
  // starts fresh at index 0 each time loading begins, stops (clearInterval
  // via the cleanup function) as soon as it ends, whichever triggers first.
  useEffect(() => {
    if (!loading) return;
    setLoadingMessageIndex(0);
    const interval = setInterval(() => {
      setLoadingMessageIndex((i) => (i + 1) % effectiveLoadingMessages.length);
    }, LOADING_MESSAGE_INTERVAL_MS);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, effectiveLoadingMessages.length]);

  // Bouton « Enregistrer ce tableau » (item 87), chat privé seulement : par
  // message, l'état de l'enregistrement et l'identifiant du document créé.
  const [savedTables, setSavedTables] = useState<Record<number, { saving?: boolean; id?: string; error?: string }>>({});
  // Indexés par position de message : à oublier quand on change de conversation.
  useEffect(() => setSavedTables({}), [activeConversationId]);

  // Lecture à voix haute (item 65) : coupée en changeant de conversation, et
  // au démontage du widget (sinon elle continue en arrière-plan).
  useEffect(() => {
    window.speechSynthesis?.cancel();
    setSpeakingIndex(null);
  }, [activeConversationId]);
  useEffect(() => {
    // Chrome charge la liste des voix au premier appel : prête au premier clic sur « Écouter ».
    window.speechSynthesis?.getVoices();
    return () => window.speechSynthesis?.cancel();
  }, []);

  function handleSpeak(index: number, content: string) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    if (speakingIndex === index) {
      setSpeakingIndex(null);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(stripMarkdownForSpeech(content));
    utterance.lang = 'fr-FR';
    const voice = pickSpeechVoice(window.speechSynthesis.getVoices());
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }
    utterance.onend = () => setSpeakingIndex((current) => (current === index ? null : current));
    utterance.onerror = () => setSpeakingIndex((current) => (current === index ? null : current));
    setSpeakingIndex(index);
    window.speechSynthesis.speak(utterance);
  }

  async function saveTable(index: number) {
    const message = messages[index];
    if (!message) return;
    const question = [...messages.slice(0, index)].reverse().find((m) => m.role === 'user')?.content.trim() ?? '';
    const title = question ? question.replace(/\s+/g, ' ').slice(0, 120) : 'Tableau';
    setSavedTables((prev) => ({ ...prev, [index]: { saving: true } }));
    try {
      const res = await fetch('/api/generated-documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'table', chatbotId, title, content: message.content }),
      });
      if (!res.ok) {
        const error = describeFailedResponse(res.status, await res.text().catch(() => ''));
        setSavedTables((prev) => ({ ...prev, [index]: { error } }));
        return;
      }
      const body = await res.json();
      setSavedTables((prev) => ({ ...prev, [index]: { id: body.id } }));
    } catch {
      setSavedTables((prev) => ({ ...prev, [index]: { error: 'Impossible de contacter le serveur.' } }));
    }
  }

  function historyUrl(conversationId?: string) {
    const params = new URLSearchParams({ chatbotId });
    if (isPublic) params.set('visitorId', visitorId!);
    if (conversationId) params.set('conversationId', conversationId);
    return `${apiEndpoint}?${params.toString()}`;
  }

  async function loadConversation(conversationId: string) {
    const res = await fetch(historyUrl(conversationId)).catch(() => null);
    if (!res?.ok) return;
    const body = await res.json().catch(() => null);
    if (Array.isArray(body?.messages)) {
      instantScrollRef.current = true;
      setActiveConversationId(conversationId);
      setMessages(body.messages);
    }
  }

  // On mount: list saved conversations for the switcher, and open the most
  // recent one (if any) so a reload doesn't lose it — see
  // supabase/migrations/0004_conversations.sql and 0005 (multiple
  // conversations per chatbot). Public mode waits for visitorId first.
  useEffect(() => {
    if (isPublic && !visitorId) return;
    // Nouvel identifiant (aucune conversation possible) ou page qui repart toujours à zéro : accueil tout de suite.
    if (isPublic && (startFresh || freshVisitorRef.current)) {
      setHistoryReady(true);
      return;
    }
    let cancelled = false;

    async function loadConversationList() {
      const res = await fetch(historyUrl()).catch(() => null);
      const body = res?.ok ? await res.json().catch(() => null) : null;
      if (cancelled) return;
      const list: ConversationSummary[] = Array.isArray(body?.conversations) ? body.conversations : [];
      setConversations(list);
      // Widget public : une conversation sans message depuis 24 h n'est pas rouverte, le visiteur revient sur l'accueil.
      if (list.length > 0 && !startFresh && (!isPublic || shouldResumeConversation(list[0].updatedAt))) {
        // La route joint la dernière conversation à la liste ; sinon (ancienne version en cache) un second appel.
        if (Array.isArray(body?.messages)) {
          instantScrollRef.current = true;
          setActiveConversationId(list[0].id);
          setMessages(body.messages);
        } else {
          await loadConversation(list[0].id);
        }
      }
      if (!cancelled) setHistoryReady(true);
    }

    loadConversationList();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPublic, visitorId, chatbotId]);

  // Fait défiler la fenêtre de messages seule : scrollIntoView entraînait aussi la page (« Démos » s'ouvrait au milieu, 2026-12-25).
  function scrollToLatest(behavior: ScrollBehavior) {
    const box = messagesRef.current;
    box?.scrollTo({ top: box.scrollHeight, behavior });
  }

  // Scroll only when a new message is *added* (user question + empty
  // assistant placeholder), not on every streamed token — otherwise the
  // view stays pinned to the bottom while a long answer streams in, and
  // you land on the end of it instead of the start once it's done.
  useEffect(() => {
    // Pas encore de message : rester en haut, sur l'accueil.
    if (messages.length > 0) scrollToLatest(instantScrollRef.current ? 'auto' : 'smooth');
    else messagesRef.current?.scrollTo({ top: 0 });
    instantScrollRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  // Cartes arrivées avant le texte (roadmap V2 P3.31) : sans ce défilement, elles resteraient sous le bord de la fenêtre.
  const lastMessage = messages[messages.length - 1];
  const cardsBeforeText = loading && lastMessage?.role === 'assistant' && !lastMessage.content && !!lastMessage.products?.length;
  useEffect(() => {
    const box = messagesRef.current;
    const row = lastMessageRef.current;
    if (!cardsBeforeText || !box || !row) return;
    // Haut de la réponse et non bas des fiches : le texte s'écrit au-dessus d'elles (P6.42).
    box.scrollTo({ top: box.scrollTop + row.getBoundingClientRect().top - box.getBoundingClientRect().top - 12, behavior: 'smooth' });
  }, [cardsBeforeText]);

  function handleReset() {
    if (loading) return;
    // No delete — the previous conversation stays in `conversations` and
    // stays reachable from the switcher. The next message creates a fresh
    // one server-side (no conversationId sent).
    setActiveConversationId(null);
    setMessages([]);
    setUploadError(null);
  }

  function handleSelectConversation(id: string) {
    if (loading || id === activeConversationId) return;
    loadConversation(id);
  }

  async function handleDeleteConversation(id: string) {
    if (loading) return;
    if (!(await confirm({ title: 'Supprimer cette conversation ?', message: 'Cette action est irréversible.', confirmLabel: 'Supprimer', tone: 'danger' }))) return;

    const res = await fetch(historyUrl(id), { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) return;

    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (id === activeConversationId) {
      setActiveConversationId(null);
      setMessages([]);
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset so picking the same file again still fires onChange.
    e.target.value = '';
    if (!file || loading || uploading || (isPublic && !visitorId)) return;

    setUploadError(null);
    const validation = validateVisitorFile(file.name, file.size);
    if (!validation.ok) {
      setUploadError(validation.error);
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.set('chatbotId', chatbotId);
      if (isPublic) form.set('visitorId', visitorId!);
      if (activeConversationId) form.set('conversationId', activeConversationId);
      form.set('file', file);

      const res = await fetch(`${apiEndpoint}/files`, { method: 'POST', body: form });
      if (!res.ok) {
        setUploadError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      const body = await res.json();

      setMessages((prev) => [
        ...prev,
        { role: 'user', content: body.content, attachment: body.attachment },
      ]);
      if (body.conversationId !== activeConversationId) {
        setConversations((prevList) => [
          {
            id: body.conversationId,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            title: body.content,
          },
          ...prevList.filter((c) => c.id !== body.conversationId),
        ]);
        setActiveConversationId(body.conversationId);
      }
      // Only set when the chatbot reads files (roadmap item 63): tell the
      // visitor up front instead of letting them ask about a file the
      // chatbot can't see.
      if (body.readable === false) {
        setUploadError("Fichier reçu, mais son contenu n'a pas pu être lu.");
      }
    } catch {
      setUploadError("Erreur lors de l'envoi du fichier.");
    } finally {
      setUploading(false);
    }
  }

  // Dictée pour remplir le champ de saisie (docs/roadmap.md item 71) : tableau
  // de bord, et widget public quand l'assistant l'autorise (roadmap V2 P6.10,
  // route publique, durée plafonnée). Pas de document créé : le texte vient
  // remplir `input` comme si l'utilisateur l'avait tapé.
  // Arrête la dictée en direct et renvoie le texte complet du champ (texte saisi avant, puis texte dicté).
  async function finishLiveDictation(): Promise<string | null> {
    const live = liveRef.current;
    if (!live) return null;
    setTranscribing(true);
    const text = await live.dictation.stop();
    live.stream.getTracks().forEach((track) => track.stop());
    if (liveRef.current === live) liveRef.current = null;
    setVoiceStream(null);
    setRecordingVoice(false);
    setLiveDictating(false);
    setTranscribing(false);
    const full = [live.base, text.trim()].filter(Boolean).join(' ');
    setInput(full);
    return full;
  }

  async function handleMicClick() {
    if (recordingVoice) {
      if (liveRef.current) void finishLiveDictation();
      else mediaRecorderRef.current?.stop();
      return;
    }
    if (isPublic && !visitorId) return;
    setUploadError(null);
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setUploadError('Votre navigateur ne permet pas la dictée. Écrivez votre question au clavier.');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setUploadError('Accès au micro refusé ou indisponible.');
      return;
    }

    // Le texte s'écrit dans le champ au fil de la parole ; si OpenAI est injoignable, repli sur l'enregistrement puis transcription.
    const base = input.trim();
    setTranscribing(true);
    let live: LiveDictation | null;
    try {
      live = await startLiveDictation({
        stream,
        url: isPublic ? '/api/public-chat/transcribe/live' : '/api/transcribe/live',
        payload: isPublic ? { chatbotId, visitorId: visitorId! } : {},
        onText: (text) => setInput([base, text].filter(Boolean).join(' ')),
        onAutoStop: () => void finishLiveDictation(),
      });
    } catch (err) {
      stream.getTracks().forEach((track) => track.stop());
      setUploadError(err instanceof LiveDictationRefused ? err.message : 'Erreur lors de la dictée.');
      setTranscribing(false);
      return;
    }
    setTranscribing(false);
    if (live) {
      liveRef.current = { dictation: live, stream, base };
      setVoiceStream(stream);
      setVoiceStartedAt(Date.now());
      setLiveDictating(true);
      setRecordingVoice(true);
      return;
    }

    const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : undefined;
    const recorder = new MediaRecorder(stream, {
      ...(mimeType && { mimeType }),
      ...(isPublic && { audioBitsPerSecond: VISITOR_DICTATION_BITRATE }),
    });
    voiceChunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) voiceChunksRef.current.push(e.data);
    };
    // Visiteur : arrêt automatique à la durée maximale, la route publique refuserait au-delà.
    const autoStop = isPublic
      ? setTimeout(() => {
          if (recorder.state !== 'inactive') recorder.stop();
        }, MAX_VISITOR_DICTATION_SECONDS * 1000)
      : null;
    recorder.onstop = async () => {
      if (autoStop) clearTimeout(autoStop);
      stream.getTracks().forEach((track) => track.stop());
      setVoiceStream(null);
      setRecordingVoice(false);
      const blob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || mimeType || 'audio/webm' });
      voiceChunksRef.current = [];
      if (blob.size === 0) return;

      setTranscribing(true);
      try {
        const form = new FormData();
        form.set('file', blob, 'dictation.webm');
        if (isPublic) {
          form.set('chatbotId', chatbotId);
          form.set('visitorId', visitorId!);
        }
        const res = await fetch(isPublic ? '/api/public-chat/transcribe' : '/api/transcribe', { method: 'POST', body: form });
        if (!res.ok) {
          setUploadError(describeFailedResponse(res.status, await res.text().catch(() => '')));
          return;
        }
        const body = await res.json();
        if (typeof body.text === 'string' && body.text.trim()) {
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${body.text.trim()}` : body.text.trim()));
        }
      } catch {
        setUploadError('Erreur lors de la transcription.');
      } finally {
        setTranscribing(false);
      }
    };

    mediaRecorderRef.current = recorder;
    recorder.start();
    setVoiceStream(stream);
    setVoiceStartedAt(Date.now());
    setRecordingVoice(true);
  }

  // Rates (or un-rates, when clicking the same thumb again) one saved answer.
  // Optimistic: the thumb lights up at once and reverts if the save fails.
  async function handleFeedback(index: number, value: 1 | -1) {
    const target = messages[index];
    if (!target?.id || !activeConversationId || (isPublic && !visitorId)) return;
    const previous = target.feedback ?? null;
    const next = previous === value ? null : value;

    const setFeedback = (feedback: 1 | -1 | null) =>
      setMessages((prev) => prev.map((m, i) => (i === index ? { ...m, feedback } : m)));

    setFeedback(next);
    const payload = {
      chatbotId,
      conversationId: activeConversationId,
      messageId: target.id,
      value: next,
    };
    const res = await fetch(apiEndpoint, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(isPublic ? { ...payload, visitorId } : payload),
    }).catch(() => null);
    if (!res?.ok) setFeedback(previous);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Envoyer pendant une dictée en direct : arrêt, texte final, puis envoi.
    if (liveRef.current) {
      void finishLiveDictation().then((text) => {
        if (text) void submitQuestion(text);
      });
      return;
    }
    void submitQuestion(input.trim());
  }

  async function submitQuestion(question: string) {
    if (!question || loading || !historyReady || (isPublic && !visitorId)) return;

    setMessages((prev) => [...prev, { role: 'user', content: question }, { role: 'assistant', content: '' }]);
    setInput('');
    setLoadingStep(null);
    setLoading(true);

    try {
      const payload = { chatbotId, question, conversationId: activeConversationId ?? undefined };
      const res = await fetch(apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isPublic ? { ...payload, visitorId } : payload),
      });

      if (!res.ok || !res.body) {
        const text = describeFailedResponse(res.status, await res.text().catch(() => ''));
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = { role: 'assistant', content: '', error: text };
          return next;
        });
        setLoading(false);
        return;
      }

      await readSseStream(res.body, (event, data) => {
        if (event === 'conversation') {
          setActiveConversationId((prev) => {
            if (prev === data.conversationId) return prev;
            // First message of a brand new conversation: add it to the
            // switcher immediately rather than waiting for a refetch.
            setConversations((prevList) => [
              {
                id: data.conversationId,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                title: prevList.find((c) => c.id === data.conversationId)?.title ?? question,
              },
              ...prevList.filter((c) => c.id !== data.conversationId),
            ]);
            return data.conversationId;
          });
        } else if (event === 'status') {
          if (showLoadingSteps) setLoadingStep((prev) => describeLoadingStep(data) ?? prev);
        } else {
          // Sources, cartes produit, notes (item 86), texte, erreur, troncature, id final : lib/chat/chatStream.ts.
          setMessages((prev) => updateLastMessage(prev, (m) => applyAnswerEvent(m, event, data)));
        }
      });
    } catch {
      // Network drop or a stream cut mid-answer: without this the visitor is
      // left with an empty bubble and no explanation.
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last?.role === 'assistant' && !last.error) {
          next[next.length - 1] = { ...last, error: GENERIC_ERROR_MESSAGE };
        }
        return next;
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`flex flex-1 flex-col overflow-hidden bg-white ${className}`}>
      {(appearance?.botName || appearance?.logoUrl || allowNewConversation) && (
        <div className="flex min-h-[3.25rem] items-center gap-2.5 border-b border-slate-200 px-4 py-2.5">
          {appearance?.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={appearance.logoUrl} alt="" className="h-7 w-7 flex-shrink-0 rounded-full object-cover" />
          )}
          {appearance?.botName && (
            <span className="min-w-0 truncate text-sm font-semibold text-slate-900">{appearance.botName}</span>
          )}
          {allowNewConversation && messages.length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              disabled={loading}
              className="ml-auto inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span aria-hidden="true">+</span>
              Nouvelle conversation
            </button>
          )}
        </div>
      )}
      {/* Public widget (client sites): never show the conversation switcher —
          a visitor only ever sees their current conversation. Browsing or
          switching between a visitor's past conversations is dashboard-only
          (ConversationsPanel, roadmap.md item 48). The internal dashboard
          "test this chatbot" preview (isPublic false) keeps the switcher. */}
      {!isPublic && (conversations.length > 0 || messages.length > 0) && (
        <div className="border-b border-slate-200 px-2 py-1.5">
          <ConversationSwitcher
            conversations={conversations}
            activeId={activeConversationId}
            onSelect={handleSelectConversation}
            onNew={handleReset}
            onDelete={handleDeleteConversation}
            disabled={loading}
          />
        </div>
      )}
      {/* overflow-anchor : les fiches arrivent avant le texte ; sans lui, le navigateur restait calé sur elles et cachait le début de la réponse (P6.42). */}
      <div ref={messagesRef} className={`flex-1 space-y-4 overflow-y-auto p-4 [overflow-anchor:none] ${compact ? '' : 'sm:p-6'}`}>
        {appearance?.welcomeMessage && (
          <div className="flex justify-start">
            <div className="max-w-[80%] break-words rounded-lg bg-slate-100 px-4 py-2.5 text-sm leading-relaxed text-slate-900">
              <ReactMarkdown components={MARKDOWN_COMPONENTS}>{appearance.welcomeMessage}</ReactMarkdown>
            </div>
          </div>
        )}

        {messages.length === 0 && emptyState}

        {!historyReady && (
          <div className="flex justify-start" role="status" aria-label="Chargement de la conversation">
            <div className="flex gap-1.5 rounded-lg bg-slate-100 px-4 py-3.5">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400 [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400 [animation-delay:300ms]" />
            </div>
          </div>
        )}

        {historyReady && messages.length === 0 && !appearance?.welcomeMessage && !emptyState && (
          <div className={`flex items-center justify-center ${suggestedQuestions.length > 0 ? 'py-4' : 'h-full'}`}>
            <p className="text-sm text-slate-500">{placeholder}</p>
          </div>
        )}

        {historyReady && messages.length === 0 && suggestedQuestions.length > 0 && (
          <div className="flex flex-wrap gap-2 motion-safe:animate-fade">
            {suggestedQuestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void submitQuestion(q)}
                disabled={loading || (isPublic && !visitorId)}
                style={accentColor && !compact ? { borderColor: accentColor } : undefined}
                className={`min-h-11 text-left text-slate-900 transition-colors disabled:opacity-50 ${
                  compact
                    ? 'w-full rounded-[10px] bg-slate-100 px-3.5 py-3 text-base font-medium leading-snug hover:bg-slate-200'
                    : `rounded-full border bg-white px-4 py-2 text-sm hover:bg-slate-50 ${accentColor ? '' : 'border-slate-300'}`
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} ref={i === messages.length - 1 ? lastMessageRef : undefined} className={`motion-safe:animate-fade ${m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}`}>
            <div
              onClick={isPublic ? (e) => reportProductClick(chatbotId, m.products, e.target) : undefined}
              style={m.role === 'user' && accentColor ? { backgroundColor: accentColor, color: accentText } : undefined}
              className={`${m.products?.length ? (compact ? 'w-full' : 'w-full sm:max-w-[85%]') : 'max-w-[85%]'} break-words px-4 py-2.5 text-base leading-relaxed ${
                m.role === 'user'
                  ? `rounded-xl rounded-br-md ${accentColor ? '' : 'bg-slate-900 text-white'}`
                  : 'rounded-xl rounded-bl-md border border-slate-200 bg-white text-slate-900'
              }`}
            >
              {compact && !!m.products?.length && (
                <div className="-mt-1.5 mb-3">
                  <ProductCards products={m.products} />
                </div>
              )}

              {m.role === 'assistant' ? (
                m.content ? (
                  <AssistantMarkdown content={m.content} />
                ) : (
                  loading &&
                  i === messages.length - 1 && (
                    <p className="animate-pulse text-slate-500">
                      {loadingStep ?? effectiveLoadingMessages[loadingMessageIndex]}
                    </p>
                  )
                )
              ) : m.attachment ? (
                <p className="flex items-center gap-2">
                  <PaperclipIcon className="h-4 w-4 flex-shrink-0" />
                  <span className="min-w-0 break-all">{m.attachment.filename}</span>
                </p>
              ) : (
                <p className="whitespace-pre-wrap">{m.content}</p>
              )}

              {m.error && <p className="mt-1 text-xs text-danger-600">{m.error}</p>}

              {m.truncated && (
                <p className="mt-1 text-xs text-brass-700">
                  Réponse tronquée (limite de longueur atteinte) : reformulez pour une réponse plus courte si besoin.
                </p>
              )}

              {!compact && m.products && m.products.length > 0 && <ProductCards products={m.products} />}

              {m.sources && m.sources.length > 0 && (
                <div className="mt-2 border-t border-slate-300/60 pt-1.5 text-xs text-slate-500">
                  Sources : {m.sources.join(', ')}
                </div>
              )}

              {!isPublic &&
                m.role === 'assistant' &&
                m.content &&
                !m.error &&
                !(loading && i === messages.length - 1) &&
                splitChatTables(m.content).some((s) => s.type === 'table') && (
                  <div className="mt-2 text-xs">
                    {savedTables[i]?.id ? (
                      <a
                        href={`/dashboard/bibliotheque/generes/${savedTables[i].id}`}
                        className="font-medium text-brand-700 hover:text-brand-800"
                      >
                        Tableau enregistré dans la Bibliothèque →
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void saveTable(i)}
                        disabled={savedTables[i]?.saving}
                        className="font-medium text-brand-700 hover:text-brand-800 disabled:opacity-50"
                      >
                        {savedTables[i]?.saving ? 'Enregistrement…' : 'Enregistrer ce tableau dans la Bibliothèque'}
                      </button>
                    )}
                    {savedTables[i]?.error && <span className="ml-2 text-danger-600">{savedTables[i].error}</span>}
                  </div>
                )}

              {showTimings && m.timings && !m.error && <AnswerTimingsPanel timings={m.timings} />}

              {m.role === 'assistant' && m.workingNotes && (
                <details className="mt-2 border-t border-slate-300/60 pt-1.5 text-xs text-slate-500">
                  <summary className="cursor-pointer select-none font-medium text-slate-600 hover:text-slate-800">
                    Détail des lectures et calculs
                  </summary>
                  <pre className="mt-1.5 max-h-72 overflow-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-600">
                    {m.workingNotes}
                  </pre>
                </details>
              )}

              {m.role === 'assistant' &&
                m.content &&
                !m.error &&
                !(loading && i === messages.length - 1) && (
                <div className="mt-1.5 flex items-center gap-1 text-slate-500">
                  <button
                    type="button"
                    onClick={() => handleSpeak(i, m.content)}
                    aria-pressed={speakingIndex === i}
                    aria-label={speakingIndex === i ? 'Arrêter la lecture' : 'Écouter cette réponse'}
                    title={speakingIndex === i ? 'Arrêter la lecture' : 'Écouter cette réponse'}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-slate-100 hover:text-slate-900 ${
                      speakingIndex === i ? 'bg-slate-200 text-slate-800' : ''
                    }`}
                  >
                    {speakingIndex === i ? (
                      <RecordingIcon className="h-4 w-4" />
                    ) : (
                      <SpeakerIcon className="h-4 w-4" />
                    )}
                  </button>
                  {m.id && ([1, -1] as const).map((value) => {
                    const active = m.feedback === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => handleFeedback(i, value)}
                        aria-pressed={active}
                        aria-label={value === 1 ? 'Réponse utile' : "Réponse pas utile"}
                        title={value === 1 ? 'Réponse utile' : 'Réponse pas utile'}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-slate-100 hover:text-slate-900 ${
                          active ? 'bg-slate-200 text-slate-800' : ''
                        }`}
                      >
                        <ThumbIcon className="h-4 w-4" down={value === -1} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {uploadError && (
        <p className="border-t border-slate-200 px-4 pt-2 text-xs text-danger-600">{uploadError}</p>
      )}
      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-200 p-3">
        {canUpload && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept={VISITOR_FILE_ACCEPT}
              onChange={handleFileSelected}
              className="hidden"
              tabIndex={-1}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading || uploading || (isPublic && !visitorId)}
              aria-label="Joindre un fichier"
              title="Joindre un fichier"
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
            >
              {uploading ? (
                <span className="text-xs">...</span>
              ) : (
                <PaperclipIcon className="h-5 w-5" />
              )}
            </button>
          </>
        )}
        {canDictate && (
          <button
            type="button"
            onClick={handleMicClick}
            disabled={loading || transcribing || (isPublic && !visitorId)}
            aria-label={recordingVoice ? 'Arrêter la dictée' : 'Dicter un message'}
            title={recordingVoice ? 'Arrêter la dictée' : 'Dicter un message'}
            className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg border transition-colors disabled:opacity-50 ${
              recordingVoice
                ? 'border-danger-300 bg-danger-50 text-danger-600 hover:bg-danger-100'
                : 'border-slate-300 text-slate-500 hover:bg-slate-50 hover:text-slate-700'
            }`}
          >
            {transcribing ? (
              <span className="text-xs">...</span>
            ) : recordingVoice ? (
              <RecordingIcon className="h-4 w-4" />
            ) : (
              <MicIcon className="h-4 w-4" />
            )}
          </button>
        )}
        {liveDictating ? (
          <Input
            type="text"
            value={input}
            readOnly
            placeholder="Je vous écoute…"
            aria-label="Votre question, en cours de dictée"
            aria-live="polite"
            className="border-brand-500 text-base ring-[3px] ring-brand-200"
          />
        ) : recordingVoice ? (
          <div className="flex min-h-11 min-w-0 flex-1 items-center rounded-lg border border-brand-500 px-3 ring-[3px] ring-brand-200">
            <VoiceRecordingStatus stream={voiceStream} startedAt={voiceStartedAt} label="Je vous écoute, cliquez sur le carré pour finir" />
          </div>
        ) : (
          <Input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={transcribing ? 'Transcription en cours…' : 'Posez votre question…'}
            aria-label="Votre question"
            className="text-base"
            disabled={loading || transcribing}
          />
        )}
        <Button
          type="submit"
          disabled={loading || !historyReady || transcribing || (liveDictating ? false : recordingVoice || !input.trim())}
          style={accentColor ? { backgroundColor: accentColor, borderColor: accentColor, color: accentText } : undefined}
        >
          Envoyer
        </Button>
      </form>
      <AiDisclosure showBranding={appearance?.showBranding} className="border-t border-slate-100 py-1.5" />
    </div>
  );
}
