// La « pieuvre » de la page d'accueil (refonte P6.6) : le corpus au centre,
// ses sources à gauche (signaux verts qui remontent), les endroits où il répond
// à droite (signaux bleus qui repartent). Animation SVG native, sans JavaScript.

const SOURCES = [
  { y: 92, title: 'catalogue.xlsx', caption: 'Excel, CSV, JSON', dot: 'fill-success-500', round: false },
  { y: 192, title: 'Fiches techniques', caption: 'PDF, même scannés', dot: 'fill-danger-500', round: false },
  { y: 300, title: 'Votre site web', caption: 'relu chaque semaine', dot: 'fill-brand-500', round: true },
  { y: 408, title: 'Drive, OneDrive', caption: 'Dropbox, Notion', dot: 'fill-brass-500', round: false },
  { y: 508, title: 'Réunions', caption: 'transcrites', dot: 'fill-night-400', round: true },
];

const CHANNELS = [
  { y: 140, title: 'Votre site', caption: 'widget' },
  { y: 300, title: 'Votre équipe', caption: 'en privé' },
  { y: 460, title: 'Vos outils IA', caption: 'Claude, ChatGPT' },
];

const CORE = { x: 360, y: 300 };

function sourcePath(y: number) {
  return `M196 ${y} C ${y === 300 ? 250 : 260} ${y}, ${y === 300 ? 270 : 255} ${CORE.y}, 322 ${CORE.y}`;
}

function channelPath(y: number) {
  return `M398 ${CORE.y} C ${y === 300 ? 450 : 470} ${CORE.y}, ${y === 300 ? 470 : 460} ${y}, 512 ${y}`;
}

export default function Pieuvre() {
  return (
    <svg
      viewBox="0 0 640 600"
      className="h-auto w-full"
      role="img"
      aria-label="Vos sources (catalogue, fiches techniques, site web, Drive, réunions) alimentent votre corpus, qui répond sur votre site, à votre équipe et dans vos outils d'IA."
    >
      <defs>
        <filter id="pieuvre-glow" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>

      <g fill="none" strokeLinecap="round">
        {SOURCES.map((s, i) => (
          <g key={s.title}>
            <path id={`pieuvre-in-${i}`} d={sourcePath(s.y)} className="stroke-night-700" strokeWidth={7} />
            <path d={sourcePath(s.y)} className="stroke-night-500" strokeWidth={1.6} strokeDasharray="2 7" />
          </g>
        ))}
        {CHANNELS.map((c, i) => (
          <g key={c.title}>
            <path id={`pieuvre-out-${i}`} d={channelPath(c.y)} className="stroke-night-700" strokeWidth={7} />
            <path d={channelPath(c.y)} className="stroke-brand-500" strokeWidth={1.6} strokeDasharray="2 7" />
          </g>
        ))}
      </g>

      {/* Signaux : animateMotion suit chaque tentacule ; durées décalées pour que rien ne batte à l'unisson. */}
      <g className="fill-signal-400">
        {SOURCES.map((s, i) => (
          <circle key={s.title} r={4}>
            <animateMotion dur={`${2 + ((i * 0.37) % 0.9)}s`} begin={`${(i * 0.45) % 1.5}s`} repeatCount="indefinite">
              <mpath href={`#pieuvre-in-${i}`} />
            </animateMotion>
          </circle>
        ))}
      </g>
      <g className="fill-brand-400">
        {CHANNELS.map((c, i) => (
          <circle key={c.title} r={4.5}>
            <animateMotion dur={`${1.6 + i * 0.25}s`} begin={`${i * 0.4}s`} repeatCount="indefinite">
              <mpath href={`#pieuvre-out-${i}`} />
            </animateMotion>
          </circle>
        ))}
      </g>

      <circle cx={CORE.x} cy={CORE.y} r={40} fill="none" strokeWidth={1.5} className="stroke-signal-400 [transform-box:fill-box] [transform-origin:center] motion-safe:animate-ring" />
      <circle cx={CORE.x} cy={CORE.y} r={40} fill="none" strokeWidth={1.5} className="stroke-signal-400 [animation-delay:1.6s] [transform-box:fill-box] [transform-origin:center] motion-safe:animate-ring" />
      <circle cx={CORE.x} cy={CORE.y} r={44} strokeWidth={2} className="fill-night-850 stroke-signal-400" />
      <circle cx={CORE.x} cy={CORE.y} r={44} opacity={0.18} filter="url(#pieuvre-glow)" className="fill-signal-400" />
      {/* Symbole « Strates » de components/ui/Logo.tsx, sans sa tuile. */}
      <g transform={`translate(${CORE.x} ${CORE.y}) scale(0.8) translate(-32 -32)`}>
        <path d="M46 11.234 A23.5 23.5 0 1 0 46 52.766 L46 44.298 A16.5 16.5 0 1 1 46 19.702 Z" className="fill-night-100" />
        <path d="M40 19.73 A13.25 13.25 0 1 0 40 44.27 L40 37.921 A7.75 7.75 0 1 1 40 26.079 Z" className="fill-brand-400" />
        <circle cx="44.5" cy="32" r="4" className="fill-signal-400" />
      </g>
      <text x={CORE.x} y={372} textAnchor="middle" className="fill-night-300 font-mono text-[12px] tracking-[0.08em]">
        VOTRE ASSISTANT
      </text>

      <g className="font-sans text-[14px]">
        {SOURCES.map((s) => (
          <g key={s.title}>
            <rect x={16} y={s.y - 22} width={180} height={46} rx={10} className="fill-night-850 stroke-night-600" />
            <rect x={28} y={s.y - 9} width={20} height={20} rx={s.round ? 10 : 5} className={s.dot} />
            <text x={58} y={s.y - 1} className="fill-night-100 font-semibold">
              {s.title}
            </text>
            <text x={58} y={s.y + 15} className="fill-night-400 font-mono text-[11px]">
              {s.caption}
            </text>
          </g>
        ))}
        {CHANNELS.map((c) => (
          <g key={c.title}>
            <rect x={512} y={c.y - 23} width={116} height={46} rx={10} className="fill-night-800 stroke-brand-500" />
            <text x={526} y={c.y - 3} className="fill-night-100 font-semibold">
              {c.title}
            </text>
            <text x={526} y={c.y + 13} className="fill-brand-300 font-mono text-[11px]">
              {c.caption}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
