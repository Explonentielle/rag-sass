'use client';

import ReactMarkdown from 'react-markdown';
import { splitChatTables } from '@/lib/documents/markdownBlocks';

// Rendu d'une réponse de l'assistant, partagé par le chat (components/ChatWidget.tsx) et la barre de recherche (roadmap V2 G2).

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isEmbedded(): boolean {
  return typeof window !== 'undefined' && window.self !== window.top;
}

// Inside the /embed iframe, a relative link in an answer ("/contact") belongs
// to the site embedding the widget, not to ours: the browser would otherwise
// resolve it against the iframe's own origin. The iframe's referrer is that
// parent page; null when the browser withholds it.
function getHostSiteOrigin(): string | null {
  try {
    return document.referrer ? new URL(document.referrer).origin : null;
  } catch {
    return null;
  }
}

function textOf(children: React.ReactNode): string {
  if (typeof children === 'string') return children;
  if (Array.isArray(children)) return children.map(textOf).join('');
  return '';
}

function ChatLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  const text = textOf(children).trim();

  if (href?.startsWith('mailto:') || EMAIL_RE.test(text)) {
    return (
      <a href={href?.startsWith('mailto:') ? href : `mailto:${text}`} className="font-semibold text-brand-700 underline">
        {children}
      </a>
    );
  }

  let resolved = href;
  if (href?.startsWith('/') && !href.startsWith('//') && isEmbedded()) {
    const hostOrigin = getHostSiteOrigin();
    if (!hostOrigin) return <span>{children}</span>;
    resolved = `${hostOrigin}${href}`;
  }

  return (
    <a href={resolved} target="_blank" rel="noreferrer" className="text-brand-700 underline">
      {children}
    </a>
  );
}

// Chat responses come back as Markdown (the LLM formats naturally with
// **bold**, lists, headers): render it instead of showing raw syntax.
// Only used for assistant bubbles; user messages render as plain text.
export const MARKDOWN_COMPONENTS = {
  p: ({ children }: { children?: React.ReactNode }) => (
    <p className="mb-2 last:mb-0">{children}</p>
  ),
  strong: ({ children }: { children?: React.ReactNode }) => (
    <strong className="font-semibold">{children}</strong>
  ),
  ul: ({ children }: { children?: React.ReactNode }) => (
    <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>
  ),
  ol: ({ children }: { children?: React.ReactNode }) => (
    <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>
  ),
  li: ({ children }: { children?: React.ReactNode }) => <li>{children}</li>,
  h1: ({ children }: { children?: React.ReactNode }) => (
    <h1 className="mb-1 mt-2 font-semibold first:mt-0">{children}</h1>
  ),
  h2: ({ children }: { children?: React.ReactNode }) => (
    <h2 className="mb-1 mt-2 font-semibold first:mt-0">{children}</h2>
  ),
  h3: ({ children }: { children?: React.ReactNode }) => (
    <h3 className="mb-1 mt-2 font-semibold first:mt-0">{children}</h3>
  ),
  a: ChatLink,
  code: ({ children }: { children?: React.ReactNode }) => (
    <code className="rounded bg-slate-200 px-1 py-0.5 font-mono text-xs">{children}</code>
  ),
};

// Dans une cellule de tableau : gras et liens, sans paragraphe autour.
const CELL_COMPONENTS = { ...MARKDOWN_COMPONENTS, p: ({ children }: { children?: React.ReactNode }) => <>{children}</> };

/**
 * Réponse de l'assistant : Markdown, plus les tableaux (item 86) que le rendu
 * Markdown seul affichait en une ligne de « | ».
 */
export default function AssistantMarkdown({ content }: { content: string }) {
  return (
    <>
      {splitChatTables(content).map((segment, i) =>
        segment.type === 'text' ? (
          <ReactMarkdown key={i} components={MARKDOWN_COMPONENTS}>
            {segment.text}
          </ReactMarkdown>
        ) : (
          <div key={i} className="mb-2 overflow-x-auto last:mb-0">
            <table className="min-w-full border-collapse text-xs">
              <thead>
                <tr>
                  {segment.header.map((cell, c) => (
                    <th key={c} className="border border-slate-300 bg-slate-200/70 px-2 py-1 text-left font-semibold">
                      <ReactMarkdown components={CELL_COMPONENTS}>{cell}</ReactMarkdown>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {segment.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, c) => (
                      <td key={c} className="border border-slate-300 bg-white/60 px-2 py-1 align-top">
                        <ReactMarkdown components={CELL_COMPONENTS}>{cell}</ReactMarkdown>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </>
  );
}
