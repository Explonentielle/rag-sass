// En-têtes et chiffres du tableau de bord, direction « V2 » (refonte P6.6,
// 2026-12-12) : même langage que la page d'accueil publique.

/** Libellé de section en mono bleu (« 01 · À traiter »), comme les repères de la page d'accueil. */
export function Eyebrow({
  index,
  children,
  as: Tag = 'p',
  id,
  className = '',
}: {
  index?: number;
  children: React.ReactNode;
  as?: 'p' | 'h2' | 'h3' | 'span';
  id?: string;
  className?: string;
}) {
  return (
    <Tag id={id} className={`text-sm font-semibold text-brand-700 ${className}`}>
      {index !== undefined && <span className="text-slate-500">{String(index).padStart(2, '0')} · </span>}
      {children}
    </Tag>
  );
}

/** En-tête d'écran : repère, grand titre, actions à droite. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  back,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Lien de retour, affiché au-dessus du repère. */
  back?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0 max-w-4xl">
        {back}
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="mt-2 font-display text-[2rem] font-semibold leading-[1.1] tracking-[-0.025em] text-slate-900 sm:text-[2.5rem]">
          {title}
        </h1>
        {description && <div className="mt-2 max-w-2xl text-sm text-slate-600">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/** Titre de bloc à l'intérieur d'un écran (onglet, réglages, aide), dans la police des titres. */
export function SectionHeading({
  title,
  description,
  id,
  size = 'md',
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  id?: string;
  size?: 'md' | 'lg';
}) {
  return (
    <div>
      <h2
        id={id}
        className={`font-display font-semibold tracking-[-0.02em] text-slate-900 ${size === 'lg' ? 'text-[1.625rem] leading-[1.15]' : 'text-[1.375rem] leading-tight'}`}
      >
        {title}
      </h2>
      {description && <div className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">{description}</div>}
    </div>
  );
}

/** Chiffre clé sur carte, avec une courbe facultative (valeurs des derniers jours). */
export function Stat({
  value,
  unit,
  label,
  tone = 'ink',
  trend,
}: {
  value: React.ReactNode;
  unit?: React.ReactNode;
  label: React.ReactNode;
  tone?: 'ink' | 'brass';
  /** Une valeur par jour, la plus ancienne en premier ; la dernière barre est mise en avant. */
  trend?: number[];
}) {
  const max = trend ? Math.max(1, ...trend) : 1;
  const brass = tone === 'brass';
  return (
    <div className={`flex flex-col gap-2.5 rounded-2xl border p-5 ${brass ? 'border-brass-300 bg-brass-50' : 'border-slate-200 bg-white'}`}>
      <dt className={`text-xs font-semibold ${brass ? 'text-brass-700' : 'text-slate-600'}`}>{label}</dt>
      <dd className="flex items-end justify-between gap-3">
        <span className={`font-display text-4xl font-semibold leading-none tracking-[-0.025em] tabular-nums ${brass ? 'text-brass-700' : 'text-slate-900'}`}>
          {value}
          {unit && <span className="ml-1 text-lg font-semibold tracking-normal text-slate-500">{unit}</span>}
        </span>
        {trend && trend.length > 1 && (
          <span aria-hidden className="flex h-9 w-24 items-end gap-[3px]">
            {trend.map((v, i) => (
              <span
                key={i}
                className={`flex-1 rounded-sm ${i === trend.length - 1 ? 'bg-brand-500' : 'bg-brand-200'} ${HEIGHTS[Math.round((v / max) * (HEIGHTS.length - 1))]}`}
              />
            ))}
          </span>
        )}
      </dd>
    </div>
  );
}

// Hauteurs discrètes en classes littérales (Tailwind ne génère pas de classe calculée).
const HEIGHTS = ['h-[2px]', 'h-[12%]', 'h-[25%]', 'h-[37%]', 'h-1/2', 'h-[62%]', 'h-3/4', 'h-[87%]', 'h-full'];
