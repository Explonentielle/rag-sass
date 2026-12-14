'use client';

import { useState } from 'react';

// Code d'intégration d'un corpus, prêt à copier (onglet Widget).
export default function EmbedCode({ origin, chatbotId }: { origin: string; chatbotId: string }) {
  const [copied, setCopied] = useState(false);
  const code = `<script\n  src="${origin}/widget.js"\n  data-chatbot-id="${chatbotId}"\n></script>`;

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
    <div className="space-y-2">
      <div className="relative">
        <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 pr-24 font-mono text-xs leading-relaxed text-slate-100">{code}</pre>
        <button
          type="button"
          onClick={copy}
          className="absolute right-2 top-2 rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20"
        >
          {copied ? 'Copié' : 'Copier'}
        </button>
      </div>
      <p className="text-xs text-slate-500">
        À coller une fois avant <code className="rounded bg-slate-100 px-1 font-mono">&lt;/body&gt;</code> sur les pages de
        votre site. Votre couleur : ajoutez <code className="rounded bg-slate-100 px-1 font-mono">data-primary-color=&quot;#…&quot;</code>.
        Cadre intégré et autres options : Aide, « Intégrer le widget sur votre site ».
      </p>
    </div>
  );
}
