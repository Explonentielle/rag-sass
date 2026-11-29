import type { Metadata } from 'next';
import { Newsreader, Plus_Jakarta_Sans, Work_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import FloatingChatWidget from '@/components/FloatingChatWidget';

// Polices chargées une seule fois ici ; --font-display (serif italique) ne sert
// qu'aux mots d'accent de la landing, les titres passent par --font-heading.
const heading = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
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
const body = Work_Sans({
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
  title: 'Corpus.ai : vos documents travaillent, pas vous',
  description:
    "Corpus.ai analyse vos contrats, factures et devis, qualifie vos leads avant le premier appel, et répond à vos questions depuis vos documents internes. Trois outils, un seul corpus de documents.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fr"
      className={`${heading.variable} ${display.variable} ${body.variable} ${label.variable}`}
    >
      <body className="font-sans">
        {children}
        <FloatingChatWidget />
      </body>
    </html>
  );
}
