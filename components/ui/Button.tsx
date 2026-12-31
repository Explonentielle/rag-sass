import { forwardRef } from 'react';
import Link from 'next/link';

const base =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:pointer-events-none disabled:opacity-60';

// Une bordure sur chaque variante (même transparente) : même taille d'un bouton à l'autre.
const variants = {
  // Encre pour l'action principale et la sélection (comme la page d'accueil) ; le bleu reste celui des liens et du focus.
  primary: 'border border-slate-900 bg-slate-900 text-white hover:border-slate-700 hover:bg-slate-700',
  secondary: 'border border-slate-400 bg-white text-slate-900 hover:border-slate-900',
  ghost: 'border border-transparent text-brand-700 hover:bg-brand-50',
  onDark: 'border border-white bg-white text-slate-900 hover:border-slate-200 hover:bg-slate-200',
  onDarkOutline: 'border border-night-500 text-white hover:border-white',
  destructive: 'border border-danger-600 bg-danger-600 text-white hover:border-danger-700 hover:bg-danger-700',
  danger: 'border border-danger-200 bg-white text-danger-600 hover:border-danger-600 hover:bg-danger-600 hover:text-white',
};

// md et lg : 44 px et plus, la cible tactile visée ; sm pour les barres d'outils denses.
const sizes = {
  sm: 'min-h-9 px-3 text-sm',
  md: 'min-h-11 px-4 text-sm',
  lg: 'min-h-12 px-6 text-base',
};

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className = '') {
  return `${base} ${variants[variant]} ${sizes[size]} ${className}`;
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', className = '', ...props }, ref) => (
    <button ref={ref} className={buttonClass(variant, size, className)} {...props} />
  )
);
Button.displayName = 'Button';

interface ButtonLinkProps extends React.ComponentProps<typeof Link> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

// Pas de préchargement par défaut : chaque lien préchargé recalcule la page côté serveur (mesure du CPU Vercel du
// 2026-12-24). prefetch peut être réactivé lien par lien.
export function ButtonLink({ variant = 'primary', size = 'md', className = '', prefetch = false, ...props }: ButtonLinkProps) {
  return <Link className={buttonClass(variant, size, className)} prefetch={prefetch} {...props} />;
}
