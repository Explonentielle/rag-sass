// « Comment vos clients le disent » : saisi ligne par ligne, enregistré dans le même texte qu'avant (« a : b ; c : d »).

export interface HintRule {
  said: string;
  meaning: string;
}

/** Une règle sans deux-points (ancienne saisie libre) garde tout son texte dans « said ». */
export function parseHintRules(text: string): HintRule[] {
  return text
    .split(/[;\n]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const at = part.indexOf(':');
      return at < 0 ? { said: part, meaning: '' } : { said: part.slice(0, at).trim(), meaning: part.slice(at + 1).trim() };
    });
}

/** Les deux séparateurs tapés par le client sont remplacés, sinon la règle serait coupée à la relecture. */
export function formatHintRules(rules: HintRule[]): string {
  return rules
    .map((r) => ({ said: r.said.replace(/[;:\n]+/g, ',').trim(), meaning: r.meaning.replace(/[;\n]+/g, ',').trim() }))
    .filter((r) => r.said || r.meaning)
    .map((r) => (r.said && r.meaning ? `${r.said} : ${r.meaning}` : r.said || `: ${r.meaning}`))
    .join(' ; ');
}
