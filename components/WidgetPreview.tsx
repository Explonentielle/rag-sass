'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import ChatWidget from '@/components/ChatWidget';
import { Icon, ICONS } from '@/components/icons';
import { readableTextOn, type WidgetAppearance } from '@/lib/chat/widgetAppearance';
import type { InheritedBrand } from '@/lib/chat/orgBrand';
import { widgetTeaserText } from '@/lib/chat/widgetTeaser';

// Aperçu en direct de l'onglet Personnaliser (roadmap V2 P6.22) : les formulaires de la page
// y poussent leurs valeurs à chaque frappe, avant même l'enregistrement.

export interface WidgetPreviewState {
  botName: string;
  welcomeMessage: string;
  suggestedQuestions: string[];
  logoUrl: string | null;
  color: string | null;
  teaserEnabled: boolean;
  teaserText: string;
}

type PreviewUpdate = (patch: Partial<WidgetPreviewState>) => void;

const PreviewContext = createContext<{ state: WidgetPreviewState; inherited?: InheritedBrand; update: PreviewUpdate } | null>(null);

const noop: PreviewUpdate = () => {};

export function WidgetPreviewProvider({
  initial,
  inherited,
  children,
}: {
  initial: WidgetPreviewState;
  /** Marque de l'organisation, montrée pour chaque réglage laissé vide. */
  inherited?: InheritedBrand;
  children: React.ReactNode;
}) {
  const [state, setState] = useState(initial);
  const update = useCallback<PreviewUpdate>((patch) => setState((s) => ({ ...s, ...patch })), []);
  const value = useMemo(() => ({ state, inherited, update }), [state, inherited, update]);
  return <PreviewContext.Provider value={value}>{children}</PreviewContext.Provider>;
}

/** Pour un formulaire : met l'aperçu à jour s'il y en a un sur la page, sinon ne fait rien. */
export function usePreviewUpdate(): PreviewUpdate {
  return useContext(PreviewContext)?.update ?? noop;
}

export function WidgetPreview({
  chatbotId,
  showBranding,
  loadingMessages,
  showLoadingSteps,
}: {
  chatbotId: string;
  showBranding: boolean;
  loadingMessages?: string[];
  showLoadingSteps: boolean;
}) {
  const ctx = useContext(PreviewContext);
  if (!ctx) return null;
  const { state, inherited } = ctx;
  const accent = state.color ?? inherited?.color ?? undefined;
  const appearance: WidgetAppearance = {
    botName: state.botName.trim() || (inherited?.botName ?? null),
    logoUrl: state.logoUrl ?? inherited?.logoUrl ?? null,
    welcomeMessage: state.welcomeMessage.trim() || null,
    suggestedQuestions: state.suggestedQuestions,
    showBranding,
  };
  const teaser = widgetTeaserText(state.teaserEnabled, state.teaserText);

  return (
    <div className="space-y-3">
      <p className="font-mono text-xs uppercase tracking-[0.1em] text-slate-500">Aperçu</p>
      <div className="h-[30rem] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-float">
        <ChatWidget
          chatbotId={chatbotId}
          placeholder="Posez votre question..."
          className="h-full"
          accentColor={accent}
          appearance={appearance}
          loadingMessages={loadingMessages}
          showLoadingSteps={showLoadingSteps}
        />
      </div>
      <div className="flex items-end justify-end gap-3">
        {teaser && (
          <div className="max-w-[16.5rem] rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-snug text-slate-800 shadow-float">
            {teaser}
          </div>
        )}
        <span
          aria-hidden
          // Couleur choisie par le client : seule valeur dynamique, comme le vrai bouton du widget.
          style={accent ? { backgroundColor: accent, color: readableTextOn(accent) } : undefined}
          className={`flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full shadow-float ${accent ? '' : 'bg-slate-900 text-white'}`}
        >
          <Icon className="h-5 w-5">{ICONS.chat}</Icon>
        </span>
      </div>
      <p className="text-xs text-slate-500">
        L’aperçu change pendant que vous réglez. Il répond vraiment, comme l’onglet Tester.
      </p>
    </div>
  );
}
