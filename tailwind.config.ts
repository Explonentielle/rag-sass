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
      },
      fontFamily: {
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        display: ['var(--font-heading)', 'var(--font-body)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-label)', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(15 23 42 / 0.05), 0 6px 16px -8px rgb(15 23 42 / 0.1)',
      },
    },
  },
  plugins: [],
};

export default config;
