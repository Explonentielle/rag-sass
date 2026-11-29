'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { describeFailedResponse } from '@/lib/userErrors';

const EXAMPLES = [
  'Compte rendu de la dernière réunion d’équipe, avec les décisions et les actions',
  'Courrier de relance pour une facture impayée depuis 30 jours, ton cordial',
  'Procédure d’accueil d’un nouveau salarié, en étapes numérotées',
];

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

// Création d'un document : rédigé à partir d'une demande (et des documents
// d'un corpus si l'un est choisi, en suivant un modèle Notion si l'un est
// donné), ou à partir de la liste des actions.
export default function GeneratedDocComposer({
  corpora,
  notionModels,
}: {
  corpora: { id: string; name: string }[];
  /** Notion connecté avec le droit d'import : ses pages peuvent servir de modèles (docs/roadmap.md item 83). */
  notionModels: boolean;
}) {
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [chatbotId, setChatbotId] = useState('');
  const [notionModel, setNotionModel] = useState('');
  const [notionPages, setNotionPages] = useState<{ id: string; name: string }[] | null>(null);
  const [pagesError, setPagesError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'prompt' | 'tasks' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function create(body: Record<string, unknown>, kind: 'prompt' | 'tasks') {
    setBusy(kind);
    setError(null);
    try {
      const res = await fetch('/api/generated-documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      const { id } = (await res.json()) as { id: string };
      router.push(`/dashboard/bibliotheque/generes/${id}`);
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setBusy(null);
    }
  }

  async function loadNotionPages() {
    setPagesError(null);
    try {
      const res = await fetch('/api/connectors/notion/items');
      if (!res.ok) {
        setPagesError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      const body = (await res.json()) as { items: { id: string; name: string }[] };
      setNotionPages(body.items);
    } catch {
      setPagesError('Impossible de charger vos pages Notion.');
    }
  }

  return (
    <section aria-label="Nouveau document" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (prompt.trim()) {
            void create({ mode: 'prompt', prompt, chatbotId: chatbotId || null, notionModel: notionModel.trim() || null }, 'prompt');
          }
        }}
        className="space-y-3"
      >
        <label htmlFor="doc-prompt" className="text-sm font-medium text-slate-900">
          Quel document voulez-vous rédiger ?
        </label>
        <textarea
          id="doc-prompt"
          value={prompt}
          rows={3}
          maxLength={4000}
          disabled={busy !== null}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={`Ex. : ${EXAMPLES[0]}`}
          className="w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-60"
        />
        {notionModels && (
          <div className="space-y-1">
            <label htmlFor="doc-notion-model" className="text-xs font-medium text-slate-600">
              Suivre un modèle Notion (facultatif)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              {notionPages && notionPages.length > 0 ? (
                <select
                  id="doc-notion-model"
                  value={notionModel}
                  disabled={busy !== null}
                  onChange={(e) => setNotionModel(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Aucun modèle</option>
                  {notionPages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="doc-notion-model"
                  value={notionModel}
                  disabled={busy !== null}
                  onChange={(e) => setNotionModel(e.target.value)}
                  placeholder="Lien d’une page ou d’un modèle Notion"
                  className={fieldClass}
                />
              )}
              {notionPages === null && (
                <Button type="button" variant="secondary" size="sm" disabled={busy !== null} onClick={() => void loadNotionPages()}>
                  Choisir parmi mes pages
                </Button>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Le document reprend les sections du modèle. Pour un modèle de base Notion, ouvrez-le et collez son lien.
            </p>
            {pagesError && <p className="text-xs text-red-600">{pagesError}</p>}
          </div>
        )}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-[14rem] flex-1 space-y-1">
            <label htmlFor="doc-corpus" className="text-xs font-medium text-slate-600">
              S&apos;appuyer sur les documents de
            </label>
            <select
              id="doc-corpus"
              value={chatbotId}
              disabled={busy !== null}
              onChange={(e) => setChatbotId(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            >
              <option value="">Aucun corpus (rédaction libre)</option>
              {corpora.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy !== null}
              onClick={() => void create({ mode: 'tasks' }, 'tasks')}
            >
              {busy === 'tasks' ? 'Création…' : 'Depuis mes actions'}
            </Button>
            <Button type="submit" size="sm" disabled={busy !== null || !prompt.trim()}>
              {busy === 'prompt' ? 'Rédaction en cours…' : 'Rédiger le document'}
            </Button>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          La rédaction prend quelques secondes et consomme des crédits selon la longueur. Vous pourrez relire et
          modifier le document avant de l&apos;envoyer.
        </p>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </section>
  );
}
