import { Instrument_Sans } from 'next/font/google';

// Accueil et démo : même police pour le texte et les titres (font-display lit --font-heading).
const instrument = Instrument_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-heading', display: 'swap' });

export const landingFont = `${instrument.className} ${instrument.variable}`;
