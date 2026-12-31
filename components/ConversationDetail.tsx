'use client';

import { useEffect, useState } from 'react';
import { SkeletonBlock } from '@/components/ui/Skeleton';

interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  sources: string[] | null;
  feedback?: 1 | -1 | null;
  attachment?: { id: string; filename: string } | null;
}

/** Fil d'une conversation, chargé à l'affichage : ligne dépliée de la liste d'un corpus, et fiche d'un prospect. */
export default function ConversationDetail({ chatbotId, conversationId }: { chatbotId: string; conversationId: string }) {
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
