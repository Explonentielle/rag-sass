import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // brand et brass reprennent la landing (app/landing.module.css : --primary,
        // --accent...) ; slate est propre au tableau de bord (neutres chauds, plus bas).
        brand: {
          50: '#eef0fe',
          100: '#e8ebfd',
          200: '#d5dbfa',
          300: '#b3bdf6',
          400: '#7d8cee',
          500: '#3447d9',
          600: '#2d3ec4',
          700: '#2536b0',
          800: '#1b2780',
          900: '#141c5c',
          950: '#0c1138',
        },
        // Neutres chauds « Registre » (refonte P6.6, 2026-12-12) : papier, filets, encre.
        slate: {
          50: '#f7f6f2',
          100: '#efede6',
          200: '#e2ded3',
          300: '#cfcabd',
          400: '#8e897d',
          500: '#67635a',
          600: '#46454c',
          700: '#34343b',
          800: '#22232a',
          900: '#111318',
          950: '#0a0b0e',
        },
        brass: {
          50: '#fff6ee',
          100: '#fdebdd',
          200: '#fad5b8',
          300: '#f8bb8f',
          400: '#f59e6b',
          500: '#e8834b',
          600: '#c9672f',
          700: '#9a4a14',
          800: '#7a3a10',
          900: '#5a2b0c',
          950: '#331806',
        },
        // Design system P6.6 (docs/design/audit.md) : états « en ligne / à jour »
        // et erreurs, à la place des emerald-* et red-* de Tailwind.
        success: {
          50: '#eaf5ee',
          100: '#d3ebdc',
          200: '#a9d6ba',
          300: '#7cbf97',
          400: '#4fa673',
          500: '#2e8b57',
          600: '#24764a',
          700: '#1f6b45',
          800: '#18553a',
          900: '#123f2b',
        },
        danger: {
          50: '#fdecea',
          100: '#fad7d2',
          200: '#f3b8b0',
          300: '#ea8e82',
          400: '#df6152',
          500: '#cc3b2a',
          600: '#b42318',
          700: '#9b1c12',
          800: '#7a170f',
          900: '#5c120b',
        },
      },
      // Coins vifs : un instrument de précision plutôt que des bulles.
      borderRadius: {
        md: '0.25rem',
        lg: '0.375rem',
        xl: '0.5rem',
        '2xl': '0.625rem',
      },
      // Texte courant à 15 px et libellés à 13 px minimum (docs/design/audit.md).
      fontSize: {
        xs: ['0.8125rem', { lineHeight: '1.125rem' }],
        sm: ['0.9375rem', { lineHeight: '1.375rem' }],
      },
      fontFamily: {
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        display: ['var(--font-heading)', 'var(--font-body)', 'system-ui', 'sans-serif'],
        // Titres-phrases et grands titres d'écran (Newsreader, chargé dans app/layout.tsx).
        serif: ['var(--font-display)', 'Georgia', 'serif'],
        mono: ['var(--font-label)', 'ui-monospace', 'monospace'],
      },
      // Une seule élévation, pour ce qui flotte (menus, fenêtres, bandeaux) ; le reste est posé sur un filet.
      boxShadow: {
        float: '0 1px 2px rgb(15 23 42 / 0.06), 0 12px 32px -12px rgb(15 23 42 / 0.22)',
      },
    },
  },
  plugins: [],
};

export default config;
