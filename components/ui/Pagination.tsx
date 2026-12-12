import { Button, ButtonLink } from '@/components/ui/Button';

/** Pages d'une liste, en liens simples (aucun JavaScript) : « 51 à 100 sur 230 · page 2 sur 5 ». */
export function Pagination({
  label,
  from,
  shown,
  total,
  page,
  pages,
  hrefFor,
}: {
  /** Nom de la navigation pour les lecteurs d'écran (« Pages des documents »). */
  label: string;
  /** Index (à partir de 0) du premier élément affiché. */
  from: number;
  shown: number;
  total: number;
  page: number;
  pages: number;
  hrefFor: (page: number) => string;
}) {
  if (pages <= 1) return null;
  const fr = (n: number) => n.toLocaleString('fr-FR');
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-600">
        {fr(from + 1)} à {fr(from + shown)} sur {fr(total)} · page {page} sur {pages}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <ButtonLink href={hrefFor(page - 1)} variant="secondary" size="sm">
            Précédents
          </ButtonLink>
        ) : (
          <Button variant="secondary" size="sm" disabled>
            Précédents
          </Button>
        )}
        {page < pages ? (
          <ButtonLink href={hrefFor(page + 1)} variant="secondary" size="sm">
            Suivants
          </ButtonLink>
        ) : (
          <Button variant="secondary" size="sm" disabled>
            Suivants
          </Button>
        )}
      </div>
    </nav>
  );
}
