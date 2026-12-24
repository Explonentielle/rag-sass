// Barre de progression ou de remplissage, par pas de 5 % : classes écrites en entier pour que Tailwind les génère
// (pas de style en ligne). Partagée par l'import de catalogue et les jauges de l'administration.
const PROGRESS_WIDTHS = [
  'w-0', 'w-[5%]', 'w-[10%]', 'w-[15%]', 'w-[20%]', 'w-[25%]', 'w-[30%]', 'w-[35%]', 'w-[40%]', 'w-[45%]', 'w-[50%]',
  'w-[55%]', 'w-[60%]', 'w-[65%]', 'w-[70%]', 'w-[75%]', 'w-[80%]', 'w-[85%]', 'w-[90%]', 'w-[95%]', 'w-full',
];

export function progressWidthClass(percent: number): string {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  return PROGRESS_WIDTHS[Math.round(clamped / 5)];
}

/** Jauge : bleue, ambre au-delà de 75 %, rouge au-delà de 90 %. */
export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const tone = percent >= 90 ? 'bg-danger-500' : percent >= 75 ? 'bg-brass-500' : 'bg-brand-500';
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={`h-full rounded-full ${tone} ${progressWidthClass(percent)}`} />
    </div>
  );
}
