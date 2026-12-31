import type { CorpusTypeId } from '@/types/database';

export function Icon({
  children,
  className = 'h-5 w-5',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function IconBadge({
  children,
  tone = 'brand',
  size = 'md',
  spacing = 'mb-4',
}: {
  children: React.ReactNode;
  tone?: 'brand' | 'white' | 'green' | 'amber' | 'red';
  size?: 'sm' | 'md';
  spacing?: string;
}) {
  const tones = {
    brand: 'bg-slate-900 text-signal-400',
    white: 'bg-white/10 text-white',
    green: 'bg-success-50 text-success-700',
    amber: 'bg-brass-50 text-brass-700',
    red: 'bg-danger-50 text-danger-600',
  };
  const sizes = {
    sm: { box: 'h-8 w-8', icon: 'h-4 w-4' },
    md: { box: 'h-10 w-10', icon: 'h-5 w-5' },
  };
  return (
    <div
      className={`flex flex-shrink-0 items-center justify-center rounded-[10px] ${sizes[size].box} ${tones[tone]} ${spacing}`}
    >
      <Icon className={sizes[size].icon}>{children}</Icon>
    </div>
  );
}

export const ICONS = {
  upload: (
    <>
      <line x1="12" y1="4" x2="12" y2="15" />
      <polyline points="8,8 12,4 16,8" />
      <polyline points="4,15 4,19 20,19 20,15" />
    </>
  ),
  index: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.5" />
      <line x1="5" y1="6" x2="5" y2="16" />
      <line x1="19" y1="6" x2="19" y2="16" />
      <ellipse cx="12" cy="16" rx="7" ry="2.5" />
    </>
  ),
  chat: (
    <>
      <rect x="3" y="5" width="18" height="11" rx="2" />
      <polyline points="8,16 7,20 11,16" />
    </>
  ),
  quote: (
    <>
      <rect x="5" y="6" width="4" height="5" rx="1" />
      <rect x="13" y="6" width="4" height="5" rx="1" />
      <line x1="7" y1="11" x2="5" y2="16" />
      <line x1="15" y1="11" x2="13" y2="16" />
    </>
  ),
  checkCircle: (
    <>
      <circle cx="12" cy="12" r="9" />
      <polyline points="8,12 11,15 16,9" />
    </>
  ),
  search: (
    <>
      <circle cx="10" cy="10" r="6" />
      <line x1="15" y1="15" x2="20" y2="20" />
    </>
  ),
  shield: (
    <>
      <polygon points="12,3 19,6 19,12 12,21 5,12 5,6" />
      <polyline points="9,12 11,14 15,10" />
    </>
  ),
  document: (
    <>
      <rect x="6" y="3" width="12" height="18" rx="1" />
      <line x1="9" y1="8" x2="15" y2="8" />
      <line x1="9" y1="12" x2="15" y2="12" />
      <line x1="9" y1="16" x2="13" y2="16" />
    </>
  ),
  bolt: <polygon points="13,2 4,14 11,14 10,22 20,9 13,9" />,
  briefcase: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <polyline points="8,7 8,4 16,4 16,7" />
      <line x1="3" y1="13" x2="21" y2="13" />
    </>
  ),
  headset: (
    <>
      <circle cx="12" cy="10" r="7" />
      <rect x="3" y="10" width="3" height="6" rx="1" />
      <rect x="18" y="10" width="3" height="6" rx="1" />
      <line x1="12" y1="17" x2="12" y2="19" />
    </>
  ),
  book: (
    <>
      <rect x="4" y="5" width="8" height="14" rx="1" />
      <rect x="12" y="5" width="8" height="14" rx="1" />
      <line x1="12" y1="5" x2="12" y2="19" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1" />
      <rect x="13" y="3" width="8" height="8" rx="1" />
      <rect x="3" y="13" width="8" height="8" rx="1" />
      <rect x="13" y="13" width="8" height="8" rx="1" />
    </>
  ),
  chart: (
    <>
      <line x1="4" y1="20" x2="20" y2="20" />
      <rect x="5" y="11" width="3.5" height="9" rx="0.5" />
      <rect x="10.25" y="5" width="3.5" height="15" rx="0.5" />
      <rect x="15.5" y="14" width="3.5" height="6" rx="0.5" />
    </>
  ),
  layers: (
    <>
      <polygon points="12,3 21,8 12,13 3,8" />
      <polyline points="3,13 12,18 21,13" />
      <polyline points="3,17.5 12,22 21,17.5" />
    </>
  ),
  settings: (
    <>
      <line x1="4" y1="6" x2="20" y2="6" />
      <circle cx="9" cy="6" r="2" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <circle cx="15" cy="12" r="2" />
      <line x1="4" y1="18" x2="20" y2="18" />
      <circle cx="7" cy="18" r="2" />
    </>
  ),
  close: (
    <>
      <line x1="5" y1="5" x2="19" y2="19" />
      <line x1="19" y1="5" x2="5" y2="19" />
    </>
  ),
  alert: (
    <>
      <polygon points="12,3 22,20 2,20" />
      <line x1="12" y1="9" x2="12" y2="14" />
      <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <line x1="3" y1="12" x2="21" y2="12" />
    </>
  ),
  logout: (
    <>
      <rect x="4" y="4" width="10" height="16" rx="1" />
      <line x1="10" y1="12" x2="20" y2="12" />
      <polyline points="16,8 20,12 16,16" />
    </>
  ),
  menu: (
    <>
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </>
  ),
  chevronDown: <polyline points="6,9 12,15 18,9" />,
  plug: (
    <>
      <path d="M9 3v5M15 3v5" />
      <path d="M6 8h12v3a6 6 0 0 1-12 0z" />
      <path d="M12 17v4" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <circle cx="12" cy="8" r="0.6" fill="currentColor" stroke="none" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" />
      <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
    </>
  ),
  contact: (
    <>
      <circle cx="10" cy="8" r="3.5" />
      <path d="M3.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M17 8.5l1.6 1.6L21.5 7" />
    </>
  ),
  sidebar: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="9" y1="4" x2="9" y2="20" />
    </>
  ),
  priceTag: (
    <>
      <path d="M3 5a2 2 0 0 1 2-2h6.2a2 2 0 0 1 1.4.6l8 8a2 2 0 0 1 0 2.8l-6.2 6.2a2 2 0 0 1-2.8 0l-8-8A2 2 0 0 1 3 11.2z" />
      <circle cx="7.5" cy="7.5" r="1.5" />
    </>
  ),
  browserHelp: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="3" y1="8.5" x2="21" y2="8.5" />
      <path d="M10.3 12.3a1.8 1.8 0 1 1 2.5 1.6c-.5.2-.8.7-.8 1.2v.3" />
      <circle cx="12" cy="17.4" r="0.6" fill="currentColor" stroke="none" />
    </>
  ),
  folder: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h3.6a2 2 0 0 1 1.4.6L11.4 7H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <line x1="3" y1="10.5" x2="21" y2="10.5" />
    </>
  ),
  documentSearch: (
    <>
      <path d="M11 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v3" />
      <polyline points="14,3 14,8 19,8" />
      <line x1="8.5" y1="12" x2="11.5" y2="12" />
      <line x1="8.5" y1="15.5" x2="10.5" y2="15.5" />
      <circle cx="16" cy="16" r="3" />
      <line x1="18.2" y1="18.2" x2="21" y2="21" />
    </>
  ),
};

// Une icône par type de corpus (liste des corpus, création) : ce que fait le type, pas une forme abstraite.
const CORPUS_TYPE_ICONS: Record<CorpusTypeId, React.ReactNode> = {
  catalogue: ICONS.priceTag,
  site: ICONS.browserHelp,
  equipe: ICONS.folder,
  analyse: ICONS.documentSearch,
};

const CORPUS_TYPE_COVERS: Record<CorpusTypeId, string> = {
  catalogue: 'bg-brass-100 text-brass-700',
  site: 'bg-brand-100 text-brand-700',
  equipe: 'bg-success-100 text-success-700',
  analyse: 'bg-slate-200 text-slate-700',
};

// Teinte douce par type (roadmap V2 P6.6) : on reconnaît le type d'un coup d'œil, sans pastille plus voyante que le titre.
const CORPUS_TYPE_TONES: Record<CorpusTypeId, string> = {
  catalogue: 'bg-brass-50 text-brass-700',
  site: 'bg-brand-50 text-brand-700',
  equipe: 'bg-success-50 text-success-700',
  analyse: 'bg-slate-100 text-slate-700',
};

/** Haut de carte d'un corpus sans photo : la teinte et l'icône de son type. */
export function CorpusTypeCover({ type }: { type: CorpusTypeId }) {
  return (
    <span aria-hidden className={`flex h-full w-full items-center justify-center ${CORPUS_TYPE_COVERS[type]}`}>
      <Icon className="h-12 w-12">{CORPUS_TYPE_ICONS[type]}</Icon>
    </span>
  );
}

export function CorpusTypeBadge({ type }: { type: CorpusTypeId }) {
  return (
    <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px] ${CORPUS_TYPE_TONES[type]}`}>
      <Icon className="h-[18px] w-[18px]">{CORPUS_TYPE_ICONS[type]}</Icon>
    </span>
  );
}
