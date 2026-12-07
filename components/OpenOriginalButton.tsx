'use client';

// Ouvre l'original d'un document dans un nouvel onglet (docs/roadmap.md item 100).
// Bouton plutôt que lien : il est placé dans des lignes déjà cliquables.

export interface OriginalSource {
  file_type: string;
  storage_path: string | null;
  source_url: string | null;
  source_provider: string | null;
}

/** Libellé du bouton selon ce qui est conservé, ou null s'il n'y a rien à ouvrir. */
export function originalLabel(doc: OriginalSource): string | null {
  if (doc.storage_path) return doc.file_type === 'url' ? 'Page enregistrée' : 'Original';
  if (doc.source_provider === 'generated') return 'Document généré';
  if (doc.file_type === 'url' && doc.source_url) return 'Page en ligne';
  return null;
}

export default function OpenOriginalButton({ documentId, doc }: { documentId: string; doc: OriginalSource }) {
  const label = originalLabel(doc);
  if (!label) return null;

  function open(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    window.open(`/api/documents/${documentId}/original`, '_blank', 'noopener');
  }

  return (
    <button
      type="button"
      onClick={open}
      title="Ouvrir le document tel qu'il a été ajouté"
      className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200"
    >
      {label} ↗
    </button>
  );
}
