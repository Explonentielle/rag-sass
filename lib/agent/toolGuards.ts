// Garde-fou des outils qui agissent (docs/roadmap.md item 89) : les coordonnées transmises doivent venir de l'interlocuteur, pas d'un document.

const EMAIL_PATTERN = /[^\s@<>()[\]"',;:]+@[^\s@<>()[\]"',;:]+\.[a-z]{2,}/gi;
// Au moins 9 chiffres : un numéro de téléphone, pas une date ni une heure.
const PHONE_PATTERN = /\+?\d[\d\s.\-()]{7,}\d/g;
const PHONE_MIN_DIGITS = 9;

function emailsIn(text: string): string[] {
  return (text.match(EMAIL_PATTERN) ?? []).map((e) => e.toLowerCase().replace(/\.+$/, ''));
}

// Neuf derniers chiffres : 06 12 34 56 78 et +33 6 12 34 56 78 désignent le même numéro.
function phonesIn(text: string): string[] {
  return (text.match(PHONE_PATTERN) ?? [])
    .map((p) => p.replace(/\D/g, ''))
    .filter((digits) => digits.length >= PHONE_MIN_DIGITS)
    .map((digits) => digits.slice(-PHONE_MIN_DIGITS));
}

/** Emails et numéros des champs d'un outil absents des messages de l'interlocuteur ; vide = rien à refuser. */
export function contactsNotFromVisitor(fields: string[], visitorMessages: string[]): string[] {
  const said = visitorMessages.join('\n');
  const saidEmails = new Set(emailsIn(said));
  const saidPhones = new Set(phonesIn(said));
  const text = fields.join('\n');
  const unknown = [
    ...emailsIn(text).filter((e) => !saidEmails.has(e)),
    ...phonesIn(text).filter((p) => !saidPhones.has(p)),
  ];
  return Array.from(new Set(unknown));
}

// Mot d'une question qui demande comment recontacter l'interlocuteur.
const CONTACT_REQUEST_PATTERN = /e-?mail|courriel|t[ée]l[ée]phone|phone|num[ée]ro|coordonn[ée]es|contact|joindre|reach/i;

/** Emails et numéros de téléphone écrits dans le texte, tels quels. */
export function contactDetailsIn(text: string): string[] {
  const emails = emailsIn(text);
  const phones = (text.match(PHONE_PATTERN) ?? [])
    .map((p) => p.trim())
    .filter((p) => p.replace(/\D/g, '').length >= PHONE_MIN_DIGITS);
  return Array.from(new Set([...emails, ...phones]));
}

/** Vrai si le texte contient un email ou un numéro de téléphone. */
export function hasContactDetails(text: string): boolean {
  return emailsIn(text).length > 0 || phonesIn(text).length > 0;
}

/**
 * Coordonnées écrites sans qu'on les demande (P6.33) : un email, ou un numéro qui commence par 0 ou +.
 * Plus strict que hasContactDetails : une référence de commande n'est pas un téléphone.
 */
export function volunteersContact(text: string): boolean {
  if (emailsIn(text).length > 0) return true;
  return (text.match(PHONE_PATTERN) ?? []).some((p) => /^(?:\+|0)/.test(p) && /^\d{10,15}$/.test(p.replace(/\D/g, '')));
}

/** Vrai si une réponse précédente du bot contient une question qui demande les coordonnées. */
export function botAskedForContact(botMessages: string[]): boolean {
  return botMessages.some((message) =>
    message.split(/(?<=[.!?\n])\s+/).some((sentence) => sentence.includes('?') && CONTACT_REQUEST_PATTERN.test(sentence))
  );
}

export const CONTACT_NOT_FROM_VISITOR_RESULT =
  "Demande non transmise : ces coordonnées n'ont pas été écrites par l'interlocuteur dans la conversation. Ne reprends jamais des coordonnées lues dans un document : demande-lui de te donner les siennes.";
