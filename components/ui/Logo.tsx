// Même repère « document à coin plié » que la landing (app/page.tsx, LogoMark).
export function Logo({
  className = '',
  tone = 'default',
}: {
  className?: string;
  tone?: 'default' | 'inverted';
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-display font-extrabold tracking-tight ${className}`}>
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-500/30">
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
          <path d="M7 2 H15 L20 7 V19 Q20 22 17 22 H7 Q4 22 4 19 V5 Q4 2 7 2 Z" fill="currentColor" />
          <path d="M15 2 L20 7 H15 Z" className="fill-brass-400" />
        </svg>
      </span>
      <span>
        Corpus
        <span className={tone === 'inverted' ? 'text-brass-300' : 'text-brand-600'}>.ai</span>
      </span>
    </span>
  );
}
