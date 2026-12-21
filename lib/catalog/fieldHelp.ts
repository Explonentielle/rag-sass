import type { CatalogFieldType } from '@/types/database';

// Aide de l'éditeur des champs (« Aider le bot à comprendre les questions ») : exemples adaptés au champ.

const partitive = (value: string) => (/^[aeiouyhàâéèêëîïôöûü]/i.test(value) ? `d’${value.toLowerCase()}` : `de ${value.toLowerCase()}`);

/** Exemple d'expression de client pour un champ, tiré de ses valeurs quand il en a. */
export function hintsExample(type: CatalogFieldType, examples: string[], unit: string): string {
  switch (type) {
    case 'liste':
      return examples.length > 0 ? `« pas ${partitive(examples[0])} », « sans ${examples[0].toLowerCase()} » : exclure ${examples[0]}` : '« sans engagement » : valeur Mensuel';
    case 'prix':
      return '« pas cher », « petit budget » : moins de 50 €';
    case 'nombre':
      return `« épais », « costaud » : au moins 100${unit ? ` ${unit}` : ''}`;
    case 'duree':
      return '« un long week-end » : 3 à 4 jours';
    case 'lieu':
      return '« au soleil en hiver » : Canaries, Antilles, Égypte';
    case 'date':
      return '« les vacances de printemps » : avril';
    default:
      return '« bio » : valeur Agriculture biologique';
  }
}

const norm = (v: string) => v.trim().toLowerCase();

/** Valeurs secondaires saisies (séparées par des virgules) contenant cette valeur ? */
export function isSecondaryValue(secondary: string, value: string): boolean {
  return secondary.split(',').some((v) => norm(v) === norm(value));
}

/** Ajoute ou retire une valeur de la liste des valeurs secondaires, sans toucher aux autres. */
export function toggleSecondaryValue(secondary: string, value: string): string {
  const values = secondary.split(',').map((v) => v.trim()).filter(Boolean);
  const next = values.some((v) => norm(v) === norm(value)) ? values.filter((v) => norm(v) !== norm(value)) : [...values, value];
  return next.join(', ');
}
