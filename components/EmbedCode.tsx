'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';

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
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <ol className="grid gap-3 border-b border-slate-200 p-4 text-sm text-slate-700 sm:grid-cols-3">
        {['Copiez le code ci-dessous.', 'Collez-le une fois, juste avant la balise </body> de votre site.', 'Publiez : la bulle apparaît en bas à droite des pages.'].map(
          (step, i) => (
            <li key={step} className="flex gap-2.5">
              <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          )
        )}
      </ol>

      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Code HTML</span>
          <Button type="button" size="sm" variant={copied ? 'secondary' : 'primary'} onClick={copy}>
            {copied ? 'Copié ✓' : 'Copier le code'}
          </Button>
        </div>
        <pre className="overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 font-mono text-[13px] leading-relaxed text-slate-100">{code}</pre>

        <ul className="space-y-1.5 text-sm text-slate-600">
          <li>
            <span className="font-medium text-slate-800">Votre couleur :</span> ajoutez la ligne{' '}
            <code className="whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">data-primary-color=&quot;#0f766e&quot;</code>{' '}
            avant <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">&gt;&lt;/script&gt;</code>.
          </li>
          <li>
            <span className="font-medium text-slate-800">Cadre intégré dans une page</span> et autres options :{' '}
            <Link href="/dashboard/docs#widget" className="font-medium text-brand-700 hover:text-brand-800">
              voir l’aide
            </Link>
            .
          </li>
        </ul>
      </div>
    </div>
  );
}
