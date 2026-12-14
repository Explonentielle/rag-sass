import { forwardRef } from 'react';

// Posé sur un filet, sans ombre : seule une surface qui flotte prend shadow-float.
export function Card({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-2xl border border-slate-200 bg-white ${className}`} {...props} />;
}

export function Container({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`mx-auto w-full max-w-7xl px-6 ${className}`} {...props} />;
}

export type BadgeTone = 'neutral' | 'blue' | 'green' | 'red' | 'amber';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-600',
  blue: 'bg-brand-50 text-brand-700',
  green: 'bg-success-50 text-success-700',
  red: 'bg-danger-50 text-danger-600',
  amber: 'bg-brass-50 text-brass-700',
};

const BADGE_DOTS: Record<BadgeTone, string> = {
  neutral: 'border-[1.5px] border-slate-500',
  blue: 'bg-brand-500',
  green: 'bg-success-500',
  red: 'bg-danger-500',
  amber: 'bg-brass-500',
};

// `dot` : pastille devant le mot, l'état ne repose jamais sur la couleur seule ; `live` la fait battre (widget en ligne).
export function Badge({
  tone = 'neutral',
  dot = false,
  live = false,
  className = '',
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone; dot?: boolean; live?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${BADGE_TONES[tone]} ${className}`}
      {...props}
    >
      {(dot || live) && (
        <span aria-hidden className="relative flex h-[7px] w-[7px] flex-shrink-0">
          {live && <span className={`absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping ${BADGE_DOTS[tone]}`} />}
          <span className={`relative h-[7px] w-[7px] rounded-full ${BADGE_DOTS[tone]}`} />
        </span>
      )}
      {children}
    </span>
  );
}

const fieldClass =
  'w-full rounded-lg border border-slate-400 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-[3px] focus:ring-brand-200 disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-danger-600';

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className = '', ...props }, ref) => <input ref={ref} className={`${fieldClass} min-h-11 py-2 ${className}`} {...props} />
);
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className = '', ...props }, ref) => <textarea ref={ref} className={`${fieldClass} py-2.5 ${className}`} {...props} />
);
Textarea.displayName = 'Textarea';

// Flèche dessinée plutôt que native : la native colle au bord et change d'un navigateur à l'autre. className règle la largeur du bloc.
export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className = '', ...props }, ref) => (
    <div className={`relative ${className}`}>
      <select ref={ref} className={`${fieldClass} min-h-11 cursor-pointer appearance-none py-2 pr-9 disabled:cursor-not-allowed`} {...props} />
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
      >
        <path d="M5 7.5l5 5 5-5" />
      </svg>
    </div>
  )
);
Select.displayName = 'Select';

export function Label({ className = '', ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={`text-sm font-medium text-slate-900 ${className}`} {...props} />;
}

/** Message d'erreur d'un champ, relié par aria-describedby. */
export function FieldError({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} className="text-xs text-danger-600">
      {children}
    </p>
  );
}
