'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { bubbleEmbedSnippet, searchEmbedSnippet } from '@/lib/chat/embedSearch';

// Carte « étapes, code, bouton Copier, notes » commune aux deux codes d'intégration de l'onglet Installer.
function EmbedCodeCard({ steps, code, children }: { steps: string[]; code: string; children: React.ReactNode }) {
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
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <ol className="grid gap-3 border-b border-slate-200 p-4 text-sm text-slate-700 sm:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step} className="flex gap-2.5">
            <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
              {i + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>

      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Code HTML</span>
          <Button type="button" size="sm" variant={copied ? 'secondary' : 'primary'} onClick={copy}>
            {copied ? 'Copié ✓' : 'Copier le code'}
          </Button>
        </div>
        <pre className="overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 font-mono text-[13px] leading-relaxed text-slate-100">{code}</pre>

        <ul className="space-y-1.5 text-sm text-slate-600">{children}</ul>
      </div>
    </div>
  );
}

function InlineCode({ children }: { children: React.ReactNode }) {
  return <code className="whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">{children}</code>;
}

function ColorNote() {
  return (
    <li>
      <span className="font-medium text-slate-800">Votre couleur :</span> ajoutez la ligne <InlineCode>data-primary-color=&quot;#0f766e&quot;</InlineCode>{' '}
      avant <InlineCode>&gt;&lt;/script&gt;</InlineCode>.
    </li>
  );
}

// Code d'intégration d'un corpus, prêt à copier (onglet Widget).
export default function EmbedCode({ origin, chatbotId }: { origin: string; chatbotId: string }) {
  return (
    <EmbedCodeCard
      steps={['Copiez le code ci-dessous.', 'Collez-le une fois, juste avant la balise </body> de votre site.', 'Publiez : la bulle apparaît en bas à droite des pages.']}
      code={bubbleEmbedSnippet(origin, chatbotId)}
    >
      <ColorNote />
      <li>
        <span className="font-medium text-slate-800">Cadre intégré dans une page</span> et autres options :{' '}
        <Link href="/dashboard/docs#widget" className="font-medium text-brand-700 hover:text-brand-800">
          voir l’aide
        </Link>
        .
      </li>
    </EmbedCodeCard>
  );
}

// Barre de recherche posée dans une page du site (roadmap V2 G2).
export function SearchBarEmbedCode({ origin, chatbotId }: { origin: string; chatbotId: string }) {
  return (
    <EmbedCodeCard
      steps={[
        'Copiez le code ci-dessous.',
        'Collez-le à l’endroit de la page où la barre doit apparaître : en-tête, page Recherche ou catalogue.',
        'Publiez : la barre prend toute la largeur de cet emplacement.',
      ]}
      code={searchEmbedSnippet(origin, chatbotId)}
    >
      <ColorNote />
      <li>
        <span className="font-medium text-slate-800">Texte du champ :</span> ajoutez{' '}
        <InlineCode>data-placeholder=&quot;Rechercher un séjour&quot;</InlineCode> pour remplacer « Rechercher un produit ou poser une question ».
      </li>
      <li>
        <span className="font-medium text-slate-800">Avec la bulle :</span> les deux codes peuvent cohabiter sur une même page, avec les mêmes sites
        autorisés.
      </li>
    </EmbedCodeCard>
  );
}
