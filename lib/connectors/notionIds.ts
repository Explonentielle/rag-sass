// Identifiant de page Notion à partir d'un lien ou d'un identifiant collé
// (docs/roadmap.md item 83) : les 32 caractères hexadécimaux en fin de lien,
// avec ou sans tirets. Sûr côté navigateur.

export function parseNotionId(value: string): string | null {
  const cleaned = value.trim().split(/[?#]/)[0].replace(/-/g, '');
  const match = cleaned.match(/([0-9a-f]{32})$/i);
  if (!match) return null;
  const hex = match[1].toLowerCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
