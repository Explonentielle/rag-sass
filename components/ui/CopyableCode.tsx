'use client';

import { useState } from 'react';

// Bloc de code avec un bouton Copier (visite guidée, Aide) ; l'onglet Widget a sa carte à lui (components/EmbedCode.tsx).
export function CopyableCode({ code, className = '' }: { code: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Copie bloquée par le navigateur : le code reste sélectionnable.
    }
  }

  return (
    <div className={`relative ${className}`}>
      <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 pr-24 font-mono text-xs leading-relaxed text-slate-100">{code}</pre>
      <button
        type="button"
        onClick={copy}
        className="absolute right-2 top-2 rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20"
      >
        {copied ? 'Copié ✓' : 'Copier'}
      </button>
    </div>
  );
}
