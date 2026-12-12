import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Palette claire de la landing (app/landing.module.css) : brand 500/700/100 =
        // --primary/--primaryDark/--primarySoft, slate 900/600/500/300/200/100/50 =
        // --ink/--inkSoft/--inkFaint/--lineStrong/--line/--surfaceAlt/--bg,
        // brass 400/700/100 = --accent/--accentInk/--accentSoft.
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
        slate: {
          50: '#fafaf7',
          100: '#f2f3fa',
          200: '#e4e6ee',
          300: '#cbd0dc',
          400: '#7a869a',
          500: '#5a6578',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
          950: '#0b1220',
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
      // Texte courant à 15 px et libellés à 13 px minimum (docs/design/audit.md).
      fontSize: {
        xs: ['0.8125rem', { lineHeight: '1.125rem' }],
        sm: ['0.9375rem', { lineHeight: '1.375rem' }],
      },
      fontFamily: {
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        display: ['var(--font-heading)', 'var(--font-body)', 'system-ui', 'sans-serif'],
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
