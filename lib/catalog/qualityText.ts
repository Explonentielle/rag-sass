import type { CatalogQualityIssue, CatalogQualityReport } from '@/types/database';

// Texte du compte rendu de qualité (P3.20) : lu par l'outil IA du client via get_import_status. Sans dépendance serveur.

export const SEVERITY_LABELS: Record<CatalogQualityIssue['severity'], string> = {
  high: 'Important',
  medium: 'À corriger',
  low: 'À vérifier',
};

/** « ligne 5 « Livre 3 » (« sur devis ») ». */
export function exampleText(example: CatalogQualityIssue['examples'][number], rowLabel: CatalogQualityReport['rowLabel']): string {
  return `${rowLabel} ${example.row} « ${example.name} »${example.value !== undefined ? ` (${example.value ? `« ${example.value} »` : 'vide'})` : ''}`;
}

export function describeQualityReport(report: CatalogQualityReport): string {
  const head = `Qualité du fichier (${report.rows} lignes${report.sampled ? '' : ', sans la relecture d’un échantillon'})`;
  if (report.issues.length === 0) return `${head} : rien à signaler.`;
  const lines = report.issues.map(
    (i) =>
      `- [${SEVERITY_LABELS[i.severity]}] ${i.title}. ${i.examples.length ? `Exemples : ${i.examples.map((e) => exampleText(e, report.rowLabel)).join(' ; ')}. ` : ''}Correction : ${i.fix}`
  );
  return `${head}, ${report.issues.length} point${report.issues.length > 1 ? 's' : ''} :\n${lines.join('\n')}`;
}
