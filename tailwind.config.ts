import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Direction « V2 » (refonte P6.6, 2026-12-12) : nuit profonde et vert signal
        // pour ce qui est vivant, neutres froids, bleu pour l'action secondaire.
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
          50: '#f4f5f8',
          100: '#eceef2',
          200: '#e3e6ec',
          300: '#cdd2dc',
          400: '#8b93a3',
          500: '#5b6475',
          600: '#4a5263',
          700: '#3a4252',
          800: '#1e2433',
          900: '#0a0f1f',
          950: '#070b1a',
        },
        // Fonds sombres (en-têtes, bandeaux) : texte en night-100 à 300.
        night: {
          100: '#e9ecf7',
          200: '#c9cfea',
          300: '#aeb6d4',
          400: '#8f99bf',
          500: '#3a4475',
          600: '#27305a',
          700: '#1c2447',
          800: '#141c42',
          850: '#0f1633',
          900: '#0b1026',
          950: '#070b1a',
        },
        // Signal : ce qui est vivant (en ligne, données qui circulent) et l'action
        // principale sur fond sombre. Jamais en texte sur fond clair.
        signal: {
          100: '#f1fbd2',
          200: '#e2f7a8',
          400: '#c6f432',
          500: '#b2dc22',
          700: '#4d6400',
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
        // Intercalaires de la page d'accueil : chacun se détache de celui qu'il recouvre.
        divider: '1px 0 6px -1px rgb(7 11 26 / 0.3), 0 14px 28px -18px rgb(7 11 26 / 0.3)',
        lifted: '0 30px 60px -20px rgb(0 0 0 / 0.6), 0 0 0 1px rgb(255 255 255 / 0.06)',
      },
      // Animations de la page d'accueil (désactivées par motion-safe: si l'utilisateur réduit les animations).
      keyframes: {
        ring: { '0%': { transform: 'scale(1)', opacity: '0.55' }, '100%': { transform: 'scale(2.1)', opacity: '0' } },
        drift: {
          '0%, 100%': { transform: 'perspective(1400px) rotateY(-16deg) rotateX(7deg) translateY(0)' },
          '50%': { transform: 'perspective(1400px) rotateY(-12deg) rotateX(5deg) translateY(-10px)' },
        },
        breathe: { '0%, 100%': { transform: 'translateZ(var(--z))' }, '50%': { transform: 'translateZ(calc(var(--z) + 26px))' } },
        caret: { '50%': { opacity: '0' } },
        // Cartes de l'accueil (ShopDeck) : celle du dessus sort par la droite, puis se glisse dessous. Le demi-tour se fait à l'arrêt, hors de l'autre carte.
        'deck-out': {
          '0%': { transform: 'none', animationTimingFunction: 'cubic-bezier(0.45, 0, 0.55, 1)' },
          '46%': { transform: 'translate(106%, 6px) rotate(3deg)', animationTimingFunction: 'cubic-bezier(0.45, 0, 0.2, 1)' },
          '100%': { transform: 'translateY(var(--deck-y))' },
        },
        // À part : mêlé au mouvement, le z-index empêcherait le navigateur de le confier à la carte graphique.
        'deck-under': { '0%, 46%': { zIndex: '30' }, '46.1%, 100%': { zIndex: '10' } },
        'deck-in': { from: { transform: 'translateY(-9px)' }, to: { transform: 'none' } },
        // Téléphone : les cartes ne bougent pas, le chat de la nouvelle monte du bas, opaque ; en largeur, le mouvement d'ordinateur mélangeait les deux chats.
        'deck-sheet': { from: { transform: 'translateY(105%)' }, to: { transform: 'none' } },
        // Apparition des messages et des suggestions du chat.
        fade: { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
      },
      animation: {
        ring: 'ring 3.2s ease-out infinite',
        drift: 'drift 7s ease-in-out infinite',
        breathe: 'breathe 6s ease-in-out infinite',
        caret: 'caret 1.4s steps(2) infinite',
        fade: 'fade 220ms ease-out',
        'deck-out': 'deck-out 900ms linear, deck-under 900ms step-end',
        'deck-sheet': 'deck-sheet 360ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        'deck-in': 'deck-in 540ms cubic-bezier(0.3, 0, 0.2, 1) 108ms backwards',
      },
    },
  },
  plugins: [],
};

export default config;
