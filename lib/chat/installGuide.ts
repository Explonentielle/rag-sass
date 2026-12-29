// Règles de l'onglet Installer (roadmap V2 P6.22), pures pour être testées : adresse du site saisie par un
// client non technique, version avec ou sans « www », texte à envoyer au webmaster.

export type InstallMode = 'bubble' | 'search';

export function isInstallMode(value: unknown): value is InstallMode {
  return value === 'bubble' || value === 'search';
}

/** « monsite.fr », « www.monsite.fr/contact » ou « https://monsite.fr » : l'origine https://… ; null si ce n'est pas une adresse. */
export function normalizeSiteAddress(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    // Une adresse publique a au moins un point (localhost mis à part, pour les essais).
    if (!url.hostname.includes('.') && url.hostname !== 'localhost') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Ajoute la version avec ou sans « www » de chaque site : un visiteur peut arriver par l'une ou l'autre. */
export function withWwwVariants(origins: string[]): string[] {
  const out: string[] = [];
  for (const origin of origins) {
    out.push(origin);
    if (!URL.canParse(origin)) continue;
    const url = new URL(origin);
    const host = url.hostname;
    // Ni IP, ni localhost, ni sous-domaine autre que www (boutique.monsite.fr reste tel quel).
    if (/^\d+(\.\d+){3}$/.test(host) || host === 'localhost') continue;
    const parts = host.split('.');
    if (host.startsWith('www.')) {
      url.hostname = host.slice(4);
    } else if (parts.length === 2) {
      url.hostname = `www.${host}`;
    } else {
      continue;
    }
    out.push(url.origin);
  }
  return Array.from(new Set(out));
}

/** Texte prêt à envoyer à la personne qui s'occupe du site, code compris. */
export function webmasterInstructions(mode: InstallMode, code: string): string {
  const where =
    mode === 'bubble'
      ? 'Il suffit de coller le code ci-dessous une seule fois, juste avant la balise </body>, pour qu’il soit présent sur toutes les pages. Une bulle de discussion apparaîtra en bas à droite.'
      : 'Il suffit de coller le code ci-dessous à l’endroit de la page où la barre de recherche doit apparaître (en-tête, page Recherche ou catalogue). Elle prend toute la largeur de cet emplacement.';
  return [
    'Bonjour,',
    '',
    `Pourriez-vous ajouter notre assistant Corpus.ai sur notre site ? ${where}`,
    '',
    code,
    '',
    'Merci beaucoup !',
  ].join('\n');
}
