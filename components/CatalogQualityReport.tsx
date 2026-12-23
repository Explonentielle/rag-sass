import type { CatalogQualityIssue, CatalogQualityReport as Report } from '@/types/database';
import ViewChunksButton from '@/components/ViewChunksButton';
import { exampleText, productPageUrl, SEVERITY_LABELS } from '@/lib/catalog/qualityText';

const SEVERITY_TONES: Record<CatalogQualityIssue['severity'], string> = {
  high: 'bg-danger-50 text-danger-700',
  medium: 'bg-brass-50 text-brass-800',
  low: 'bg-slate-100 text-slate-600',
};

// Compte rendu de qualité du fichier d'un import (roadmap V2 P3.20) : quoi corriger dans la source, avec les lignes en exemple.
export default function CatalogQualityReport({ report }: { report: Report }) {
  const count = report.issues.length;
  if (count === 0) {
    return (
      <p className="w-full rounded-lg border border-success-200 bg-success-50 px-3 py-2 text-sm text-success-800">
        Qualité de votre fichier : rien à signaler sur {report.rows} lignes.
      </p>
    );
  }
  return (
    <details className="w-full rounded-lg border border-slate-200 bg-white" open={report.issues.some((i) => i.severity === 'high')}>
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-slate-800">
        Qualité de votre fichier : {count} point{count > 1 ? 's' : ''} à regarder sur {report.rows} lignes
      </summary>
      <div className="space-y-3 border-t border-slate-200 px-3 py-3">
        <p className="text-xs text-slate-500">
          À corriger de préférence dans votre fichier source, que lisent aussi votre site et les comparateurs, puis à réimporter : seuls
          les produits modifiés sont réindexés.
        </p>
        <ul className="space-y-3">
          {report.issues.map((issue) => (
            <li key={`${issue.kind}-${issue.title}`} className="text-sm">
              <p className="text-slate-900">
                <span className={`mr-2 rounded-full px-2 py-0.5 text-xs font-semibold ${SEVERITY_TONES[issue.severity]}`}>
                  {SEVERITY_LABELS[issue.severity]}
                </span>
                {issue.title}
              </p>
              {issue.examples.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-xs text-slate-600">
                  {issue.examples.map((example) => (
                    <QualityExample key={example.row} example={example} rowLabel={report.rowLabel} />
                  ))}
                </ul>
              )}
              <p className="mt-1 text-xs text-slate-700">
                <span className="font-medium">Correction : </span>
                {issue.fix}
              </p>
            </li>
          ))}
        </ul>
        {!report.sampled && <p className="text-xs text-slate-500">La relecture d’un échantillon par l’IA n’a pas pu être faite pour cet import.</p>}
      </div>
    </details>
  );
}

// Produit cité (roadmap V2 P3.27) : sa page et sa fiche indexée, quand l'import les a notées (absentes des anciens comptes rendus).
function QualityExample({ example, rowLabel }: { example: CatalogQualityIssue['examples'][number]; rowLabel: Report['rowLabel'] }) {
  const text = exampleText(example, rowLabel);
  const url = productPageUrl(example.url);
  if (!url && !example.documentId) return <li>{text}</li>;
  return (
    <li>
      <span className="flex flex-wrap items-center gap-x-1">
        <span className="mr-1">{text}</span>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Page du produit « ${example.name} » (nouvel onglet)`}
            className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50"
          >
            Page du produit
          </a>
        )}
        {example.documentId && <ViewChunksButton documentId={example.documentId} />}
      </span>
    </li>
  );
}
