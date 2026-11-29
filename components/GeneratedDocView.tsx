'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import { Button } from '@/components/ui/Button';
import { describeFailedResponse } from '@/lib/userErrors';

const MARKDOWN = {
  h1: ({ children }: { children?: React.ReactNode }) => <h2 className="mb-2 mt-6 text-xl font-semibold text-slate-900 first:mt-0">{children}</h2>,
  h2: ({ children }: { children?: React.ReactNode }) => <h3 className="mb-2 mt-5 text-lg font-semibold text-slate-900 first:mt-0">{children}</h3>,
  h3: ({ children }: { children?: React.ReactNode }) => <h4 className="mb-1.5 mt-4 font-semibold text-slate-900 first:mt-0">{children}</h4>,
  p: ({ children }: { children?: React.ReactNode }) => <p className="mb-3 leading-relaxed text-slate-700">{children}</p>,
  ul: ({ children }: { children?: React.ReactNode }) => <ul className="mb-3 list-disc space-y-1 pl-6 text-slate-700">{children}</ul>,
  ol: ({ children }: { children?: React.ReactNode }) => <ol className="mb-3 list-decimal space-y-1 pl-6 text-slate-700">{children}</ol>,
  strong: ({ children }: { children?: React.ReactNode }) => <strong className="font-semibold text-slate-900">{children}</strong>,
  hr: () => <hr className="my-5 border-slate-200" />,
};

// Lecture et modification d'un document généré.
export default function GeneratedDocView({
  id,
  initialTitle,
  initialContent,
  inMemory,
}: {
  id: string;
  initialTitle: string;
  initialContent: string;
  inMemory: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/generated-documents/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      const body = (await res.json()) as { warning?: string };
      if (body.warning) setNotice(body.warning);
      else if (inMemory) setNotice('Enregistré. La mémoire du corpus a été mise à jour.');
      setEditing(false);
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-3">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{editing ? 'Modification' : 'Aperçu'}</p>
        {editing ? (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={() => {
                setTitle(initialTitle);
                setContent(initialContent);
                setEditing(false);
              }}
            >
              Annuler
            </Button>
            <Button type="button" size="sm" disabled={saving || !title.trim()} onClick={() => void save()}>
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </div>
        ) : (
          <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(true)}>
            Modifier
          </Button>
        )}
      </div>

      <div className="px-6 py-6 sm:px-10 sm:py-8">
        {editing ? (
          <div className="space-y-3">
            <label htmlFor="doc-title" className="sr-only">
              Titre
            </label>
            <input
              id="doc-title"
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-lg font-semibold text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
            <label htmlFor="doc-content" className="sr-only">
              Contenu
            </label>
            <textarea
              id="doc-content"
              value={content}
              rows={24}
              onChange={(e) => setContent(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm leading-relaxed text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
            <p className="text-xs text-slate-500">
              Mise en forme : # Titre, ## Sous-titre, - liste, 1. liste numérotée, **gras**.
            </p>
          </div>
        ) : (
          <>
            <h1 className="mb-6 text-2xl font-semibold tracking-tight text-slate-900">{initialTitle}</h1>
            <div className="text-[15px]">
              <ReactMarkdown components={MARKDOWN}>{initialContent}</ReactMarkdown>
            </div>
          </>
        )}
        {notice && <p className="mt-3 text-sm text-emerald-700">{notice}</p>}
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </div>
    </article>
  );
}
