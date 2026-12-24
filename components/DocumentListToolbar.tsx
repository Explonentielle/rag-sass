import Link from 'next/link';
import { LIST_PAGE_SIZES, pageCount, type ListView } from '@/lib/documents/listView';

// Recherche par nom, nombre de lignes par page et pages d'une liste de l'onglet Connaissances, sans JavaScript :
// un formulaire GET et des liens. Les réglages de l'autre liste de la page sont gardés dans l'adresse.

export interface ListParamNames {
  query: string;
  page: string;
  size: string;
}

export default function DocumentListToolbar({
  baseHref,
  tab,
  anchor,
  names,
  view,
  total,
  shown,
  keep,
  placeholder,
  noun,
}: {
  baseHref: string;
  tab: string;
  /** Identifiant de la section, pour revenir sur la liste après une recherche ou un changement de page. */
  anchor: string;
  names: ListParamNames;
  view: ListView;
  total: number;
  shown: number;
  /** Paramètres de l'autre liste à garder tels quels. */
  keep: Record<string, string>;
  placeholder: string;
  noun: string;
}) {
  const pages = pageCount(total, view.size);
  const href = (next: Partial<ListView>) => {
    const v = { ...view, ...next };
    const params = new URLSearchParams({
      tab,
      ...keep,
      ...(v.query && { [names.query]: v.query }),
      ...(v.page > 1 && { [names.page]: String(v.page) }),
      ...(v.size !== LIST_PAGE_SIZES[0] && { [names.size]: String(v.size) }),
    });
    return `${baseHref}?${params.toString()}#${anchor}`;
  };

  return (
    <div className="mb-3 space-y-2">
      <form action={`${baseHref}#${anchor}`} method="get" className="flex flex-wrap gap-2">
        <input type="hidden" name="tab" value={tab} />
        {Object.entries(keep).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {view.size !== LIST_PAGE_SIZES[0] && <input type="hidden" name={names.size} value={view.size} />}
        <input
          type="search"
          name={names.query}
          defaultValue={view.query}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-w-0 flex-1 basis-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        />
        <button type="submit" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:border-slate-900">
          Chercher
        </button>
        {view.query && (
          <Link prefetch={false} href={href({ query: '', page: 1 })} className="self-center px-1 text-sm text-slate-600 hover:text-slate-900">
            Effacer
          </Link>
        )}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-slate-600">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`Nombre de ${noun} par page`}>
          <span className="mr-1">Afficher</span>
          {LIST_PAGE_SIZES.map((size) =>
            size === view.size ? (
              <span key={size} aria-current="true" className="rounded-md bg-slate-900 px-2 py-0.5 font-medium text-white">
                {size}
              </span>
            ) : (
              <Link prefetch={false} key={size} href={href({ size, page: 1 })} className="rounded-md px-2 py-0.5 hover:bg-slate-100">
                {size}
              </Link>
            )
          )}
          <span className="ml-1">par page</span>
        </div>
        {pages > 1 && (
          <nav className="flex flex-wrap items-center gap-2" aria-label={`Pages des ${noun}`}>
            {view.page > 1 && (
              <Link prefetch={false} href={href({ page: view.page - 1 })} className="rounded px-2 py-1 hover:bg-slate-100">
                ← Précédents
              </Link>
            )}
            <span>
              Page {view.page} sur {pages} ({shown.toLocaleString('fr-FR')} affichés)
            </span>
            {view.page < pages && (
              <Link prefetch={false} href={href({ page: view.page + 1 })} className="rounded px-2 py-1 hover:bg-slate-100">
                Suivants →
              </Link>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}
