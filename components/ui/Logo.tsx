// Symbole « Strates » (2026-12-14) : un C en deux couches (vos sources, sa mémoire) d'où sort la réponse en vert.
// Les mêmes tracés servent à app/icon.svg (version réduite) : modifier l'un, c'est modifier l'autre.
const TILE = 'M32 0 C58 0 64 6 64 32 C64 58 58 64 32 64 C6 64 0 58 0 32 C0 6 6 0 32 0 Z';
const TILE_SMALL = 'M16 0 C29 0 32 3 32 16 C32 29 29 32 16 32 C3 32 0 29 0 16 C0 3 3 0 16 0 Z';

// reduced : sous ~20 px la strate du milieu devient illisible, on ne garde que le C et le point (comme le favicon).
export function LogoMark({ className = 'h-7 w-7', reduced = false }: { className?: string; reduced?: boolean }) {
  if (reduced) {
    return (
      <svg viewBox="0 0 32 32" className={`flex-shrink-0 ${className}`} aria-hidden="true">
        <path d={TILE_SMALL} className="fill-night-950" />
        <path d="M22.5 5.9 A11.5 11.5 0 1 0 22.5 26.1 L22.5 21.1 A7.5 7.5 0 1 1 22.5 10.9 Z" className="fill-night-100" />
        <circle cx="22" cy="16" r="2.6" className="fill-signal-400" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className={`flex-shrink-0 ${className}`} aria-hidden="true">
      <path d={TILE} className="fill-night-950" />
      <g transform="translate(32 32) scale(0.9) translate(-32 -32)">
        <path d="M46 11.234 A23.5 23.5 0 1 0 46 52.766 L46 44.298 A16.5 16.5 0 1 1 46 19.702 Z" className="fill-night-100" />
        <path d="M40 19.73 A13.25 13.25 0 1 0 40 44.27 L40 37.921 A7.75 7.75 0 1 1 40 26.079 Z" className="fill-brand-400" />
        <circle cx="44.5" cy="32" r="4" className="fill-signal-400" />
      </g>
    </svg>
  );
}

// Le point de « Corpus.ai » est un disque : vert sur fond sombre, bleu sur fond clair (le vert y manque de contraste).
export function Wordmark({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  return (
    <span className="whitespace-nowrap">
      Corpus
      <span aria-hidden="true" className={`mx-[0.04em] inline-block h-[0.2em] w-[0.2em] rounded-full ${tone === 'dark' ? 'bg-signal-400' : 'bg-brand-500'}`} />
      <span className="sr-only">.</span>
      <span className={tone === 'dark' ? 'text-night-400' : 'text-slate-400'}>ai</span>
    </span>
  );
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-display text-[17px] font-extrabold tracking-[-0.03em] ${className}`}>
      <LogoMark />
      <Wordmark />
    </span>
  );
}
