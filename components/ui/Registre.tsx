// Langage « Registre » (refonte P6.6, 2026-12-12) : titres-phrases en serif,
// libellés en capitales mono, gros chiffres, sections séparées par des filets.

/** Libellé technique en capitales mono : « 01 · À traiter », « Semaine 50 ». */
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
    <Tag id={id} className={`font-mono text-xs font-medium uppercase tracking-[0.08em] text-slate-500 ${className}`}>
      {index !== undefined && <span className="text-brass-700">{String(index).padStart(2, '0')} · </span>}
      {children}
    </Tag>
  );
}

/** En-tête d'écran : repère technique, titre serif, actions à droite, filet d'encre dessous. */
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
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b-2 border-slate-900 pb-6">
      <div className="min-w-0 max-w-4xl">
        {back}
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="mt-2 font-serif text-[2.5rem] font-normal leading-[1.1] tracking-[-0.02em] text-slate-900 sm:text-[3.25rem]">
          {title}
        </h1>
        {description && <div className="mt-3 max-w-2xl text-sm text-slate-600">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/** Gros chiffre de tableau de bord, avec son libellé mono dessous. */
export function Stat({
  value,
  unit,
  label,
  tone = 'ink',
}: {
  value: React.ReactNode;
  unit?: React.ReactNode;
  label: React.ReactNode;
  tone?: 'ink' | 'brass';
}) {
  return (
    <div className="flex flex-col-reverse gap-1 border-t border-slate-300 pt-4">
      <dt className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">{label}</dt>
      <dd className={`font-display text-[2.75rem] font-extrabold leading-none tracking-[-0.035em] tabular-nums ${tone === 'brass' ? 'text-brass-700' : 'text-slate-900'}`}>
        {value}
        {unit && <span className="ml-1 text-xl font-semibold tracking-normal text-slate-500">{unit}</span>}
      </dd>
    </div>
  );
}
