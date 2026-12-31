import type { Metadata } from 'next';
import { Newsreader, Instrument_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import FloatingChatWidget from '@/components/FloatingChatWidget';
import { ConfirmProvider } from '@/components/ui/ConfirmDialog';

// Polices chargées une seule fois ici ; --font-display (serif italique) ne sert
// qu'aux mots d'accent de la landing, les titres passent par --font-heading.
// Instrument Sans pour le texte et les titres, comme la page d'accueil (alignement du style, roadmap V2 P6.49).
const heading = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-heading',
  display: 'swap',
});
const display = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
});
const body = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});
const label = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-label',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Corpus.ai : l’IA qui connaît votre catalogue et répond à vos clients',
  description:
    "Corpus.ai transforme votre catalogue produits, vos fiches techniques et les pages de votre site en un corpus qui conseille vos visiteurs à toute heure, cite ses sources et vous transmet les demandes sérieuses. Prix affichés, sans engagement.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fr"
      className={`${heading.variable} ${display.variable} ${body.variable} ${label.variable}`}
    >
      <body className="font-sans">
        <ConfirmProvider>
          {children}
          <FloatingChatWidget />
        </ConfirmProvider>
      </body>
    </html>
  );
}
