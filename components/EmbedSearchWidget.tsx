'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Card';
import ProductCards from '@/components/ProductCards';
import AssistantMarkdown from '@/components/chat/AssistantMarkdown';
import AiDisclosure from '@/components/chat/AiDisclosure';
import { applyAnswerEvent, readSseStream, updateLastMessage, type StreamedAnswer } from '@/lib/chat/chatStream';
import { reportProductClick } from '@/lib/chat/productClick';
import { searchHeightMessage } from '@/lib/chat/embedSearch';
import { LOADING_MESSAGE_INTERVAL_MS, describeLoadingStep, resolveLoadingMessages } from '@/lib/chat/loadingMessages';
import { getOrCreateVisitorId } from '@/lib/chat/visitorId';
import type { WidgetAppearance } from '@/lib/chat/widgetAppearance';
import { readableTextOn } from '@/lib/chat/widgetAppearance';
import { GENERIC_ERROR_MESSAGE, describeFailedResponse } from '@/lib/userErrors';

/** Une demande du visiteur et la réponse reçue (recherche de départ, puis chaque précision). */
interface SearchTurn extends StreamedAnswer {
  question: string;
}

function TurnResult({ chatbotId, turn, loadingText }: { chatbotId: string; turn: SearchTurn; loadingText: string | null }) {
  return (
    <div onClick={(e) => reportProductClick(chatbotId, turn.products, e.target)}>
      <div className="text-base leading-relaxed text-slate-900">
        {turn.content ? (
          <AssistantMarkdown content={turn.content} />
        ) : (
          loadingText && <p className="animate-pulse text-slate-500">{loadingText}</p>
        )}
      </div>
      {turn.error && <p className="mt-2 text-sm text-danger-600">{turn.error}</p>}
      {turn.truncated && (
        <p className="mt-1 text-xs text-brass-700">
          Réponse tronquée (limite de longueur atteinte) : reformulez pour une réponse plus courte si besoin.
        </p>
      )}
      {turn.products && turn.products.length > 0 && <ProductCards products={turn.products} layout="grid" />}
      {turn.sources && turn.sources.length > 0 && <p className="mt-3 text-xs text-slate-500">Sources : {turn.sources.join(', ')}</p>}
    </div>
  );
}

// Barre de recherche dans la page du client (roadmap V2 G2) : /embed?mode=search, même route que la bulle, hauteur envoyée à widget.js.
export default function EmbedSearchWidget({
  chatbotId,
  placeholder,
  accentColor,
  loadingMessages,
  showLoadingSteps,
  appearance,
}: {
  chatbotId: string;
  placeholder: string;
  accentColor?: string;
  loadingMessages?: string[];
  showLoadingSteps?: boolean;
  appearance?: WidgetAppearance;
}) {
  const accentText = accentColor ? readableTextOn(accentColor) : undefined;
  const accentButtonStyle = accentColor ? { backgroundColor: accentColor, borderColor: accentColor, color: accentText } : undefined;
  const suggestedQuestions = appearance?.suggestedQuestions ?? [];
  const effectiveLoadingMessages = resolveLoadingMessages(loadingMessages);
  const fieldId = useId();

  const [visitorId, setVisitorId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [refinement, setRefinement] = useState('');
  const [turns, setTurns] = useState<SearchTurn[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState<string | null>(null);
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Même identifiant que la bulle : les limites par visiteur et la liste des conversations du dashboard restent communes.
  useEffect(() => {
    setVisitorId(getOrCreateVisitorId().id);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || window.parent === window) return;
    const report = () => window.parent.postMessage(searchHeightMessage(root.getBoundingClientRect().height), '*');
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(report);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!loading) return;
    setLoadingMessageIndex(0);
    const interval = setInterval(() => {
      setLoadingMessageIndex((i) => (i + 1) % effectiveLoadingMessages.length);
    }, LOADING_MESSAGE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [loading, effectiveLoadingMessages.length]);

  // refine : la question continue la conversation en cours ; sinon c'est une nouvelle recherche, sans l'historique de la précédente.
  async function ask(rawQuestion: string, refine: boolean) {
    const question = rawQuestion.trim();
    if (!question || loading || !visitorId) return;

    const continuedConversationId = refine ? conversationId : null;
    if (!refine) {
      setConversationId(null);
      setQuery(question);
    }
    setTurns((prev) => [...(refine ? prev : []), { question, content: '' }]);
    setRefinement('');
    setLoadingStep(null);
    setLoading(true);

    try {
      const res = await fetch('/api/public-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatbotId, question, conversationId: continuedConversationId ?? undefined, visitorId }),
      });

      if (!res.ok || !res.body) {
        const error = describeFailedResponse(res.status, await res.text().catch(() => ''));
        setTurns((prev) => updateLastMessage(prev, (turn) => ({ ...turn, error })));
        return;
      }

      await readSseStream(res.body, (event, data) => {
        if (event === 'conversation') {
          if (typeof data.conversationId === 'string') setConversationId(data.conversationId);
        } else if (event === 'status') {
          if (showLoadingSteps) setLoadingStep((prev) => describeLoadingStep(data) ?? prev);
        } else {
          setTurns((prev) => updateLastMessage(prev, (turn) => applyAnswerEvent(turn, event, data)));
        }
      });
    } catch {
      setTurns((prev) => updateLastMessage(prev, (turn) => (turn.error ? turn : { ...turn, error: GENERIC_ERROR_MESSAGE })));
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    if (loading) return;
    setTurns([]);
    setConversationId(null);
    setQuery('');
    setRefinement('');
    searchInputRef.current?.focus();
  }

  const current = turns.length > 0 ? turns[turns.length - 1] : null;
  const previous = turns.slice(0, -1);
  const loadingText = loading ? loadingStep ?? effectiveLoadingMessages[loadingMessageIndex] : null;

  return (
    <div ref={rootRef} data-embed-search className="p-1">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(query, false);
          }}
          className="flex gap-2"
        >
          <label htmlFor={`${fieldId}-search`} className="sr-only">
            Rechercher
          </label>
          <Input
            ref={searchInputRef}
            id={`${fieldId}-search`}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            enterKeyHint="search"
            autoComplete="off"
            className="text-base"
          />
          <Button type="submit" disabled={loading || !visitorId || !query.trim()} style={accentButtonStyle} className="flex-shrink-0">
            Rechercher
          </Button>
        </form>

        {turns.length === 0 && suggestedQuestions.length > 0 && (
          <div className="mt-3">
            <p id={`${fieldId}-examples`} className="text-xs font-medium text-slate-500">
              Exemples de recherches
            </p>
            <ul aria-labelledby={`${fieldId}-examples`} className="mt-2 flex flex-wrap gap-2">
              {suggestedQuestions.map((q) => (
                <li key={q}>
                  <button
                    type="button"
                    onClick={() => void ask(q, false)}
                    disabled={loading || !visitorId}
                    style={accentColor ? { borderColor: accentColor } : undefined}
                    className={`min-h-11 rounded-full border bg-white px-4 py-2 text-left text-sm text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-50 ${
                      accentColor ? '' : 'border-slate-300'
                    }`}
                  >
                    {q}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div aria-live="polite" aria-busy={loading}>
          {previous.length > 0 && (
            <div className="mt-4 space-y-2">
              {previous.map((turn, i) => (
                <details key={i} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                  <summary className="cursor-pointer select-none text-slate-600 hover:text-slate-900">
                    {i === 0 ? 'Recherche' : 'Précision'} : <span className="font-medium text-slate-900">{turn.question}</span>
                  </summary>
                  <div className="mt-2">
                    <TurnResult chatbotId={chatbotId} turn={turn} loadingText={null} />
                  </div>
                </details>
              ))}
            </div>
          )}

          {current && (
            <section className="mt-4" aria-label="Résultat de la recherche">
              <p className="mb-2 text-sm text-slate-500">
                {previous.length > 0 ? 'Précision' : 'Votre recherche'} :{' '}
                <span className="font-semibold text-slate-900">{current.question}</span>
              </p>
              <TurnResult chatbotId={chatbotId} turn={current} loadingText={loadingText} />
            </section>
          )}
        </div>

        {current && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(refinement, true);
            }}
            className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-end"
          >
            <div className="min-w-0 flex-1">
              <label htmlFor={`${fieldId}-refine`} className="mb-1 block text-sm font-medium text-slate-700">
                Affiner la recherche
              </label>
              <Input
                id={`${fieldId}-refine`}
                type="text"
                value={refinement}
                onChange={(e) => setRefinement(e.target.value)}
                placeholder="Précisez : budget, taille, date, disponibilité..."
                autoComplete="off"
                className="text-base"
              />
            </div>
            <div className="flex flex-shrink-0 gap-2">
              <Button type="submit" variant="secondary" disabled={loading || !visitorId || !refinement.trim()}>
                Affiner
              </Button>
              <Button type="button" variant="ghost" onClick={handleReset} disabled={loading}>
                Nouvelle recherche
              </Button>
            </div>
          </form>
        )}

        <AiDisclosure showBranding={appearance?.showBranding} className="mt-4" />
      </div>
    </div>
  );
}
