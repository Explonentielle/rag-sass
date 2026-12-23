'use client';

import { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { SkeletonBlock } from '@/components/ui/Skeleton';
import { chunkBody } from '@/lib/rag/chunkContext';

interface Chunk {
  content: string;
  chunkIndex: number;
}

// Lets someone inspect what ingestion actually indexed for a document
// (docs/roadmap.md item 45) — especially useful with AI-assisted indexing
// (item 18), whose output isn't deterministic and is worth double-checking
// what the model actually produced. Fetched lazily on click, not preloaded
// with the document list — most documents are never inspected.
export default function ViewChunksButton({ documentId }: { documentId: string }) {
  const [open, setOpen] = useState(false);
  const [chunks, setChunks] = useState<Chunk[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleOpen() {
    setOpen(true);
    if (chunks !== null) return; // already fetched, don't refetch on reopen
    setLoading(true);
    setError(null);

    const res = await fetch(`/api/documents/${documentId}/chunks`);
    setLoading(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || 'Impossible d’afficher ce contenu pour le moment.');
      return;
    }
    const body = await res.json();
    setChunks(body.chunks);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="min-h-9 rounded-lg px-2.5 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50"
      >
        Ce que le corpus a lu
      </button>

      <Dialog open={open} onClose={() => setOpen(false)} size="md" title="Ce que le corpus a lu" description="Le texte que l’assistant utilise pour répondre, découpé en passages, dans l’ordre. S’il manque quelque chose d’important, remplacez le document par une version plus lisible.">
        <div className="max-h-[60vh] space-y-3 overflow-y-auto">
          {loading && (
            <div className="space-y-3" role="status" aria-label="Chargement">
              <SkeletonBlock className="h-20 w-full" />
              <SkeletonBlock className="h-20 w-full" />
            </div>
          )}
          {error && <p className="text-sm text-danger-600">{error}</p>}
          {chunks?.length === 0 && <p className="text-sm text-slate-600">Aucun passage trouvé pour ce document.</p>}
          {chunks?.map((chunk) => (
            <div key={chunk.chunkIndex} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="mb-1.5 text-xs font-medium text-slate-600">Passage {chunk.chunkIndex + 1}</p>
              {/* Sans l'en-tête de contexte répété en tête de chaque passage pour la recherche : il doublait le début de la fiche. */}
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{chunkBody(chunk.content)}</p>
            </div>
          ))}
        </div>
      </Dialog>
    </>
  );
}
