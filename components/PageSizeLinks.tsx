import Link from 'next/link';
import { LIST_PAGE_SIZES } from '@/lib/documents/listView';

// « Afficher 25 50 100 200 1000 par page » en liens simples, partagé par les listes du tableau de bord (sans JavaScript).
export default function PageSizeLinks({ current, hrefFor, noun }: { current: number; hrefFor: (size: number) => string; noun: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1 text-sm text-slate-600" role="group" aria-label={`Nombre de ${noun} par page`}>
      <span className="mr-1">Afficher</span>
      {LIST_PAGE_SIZES.map((size) =>
        size === current ? (
          <span key={size} aria-current="true" className="rounded-md bg-slate-900 px-2 py-0.5 font-medium text-white">
            {size}
          </span>
        ) : (
          <Link key={size} prefetch={false} href={hrefFor(size)} className="rounded-md px-2 py-0.5 hover:bg-slate-100">
            {size}
          </Link>
        )
      )}
      <span className="ml-1">par page</span>
    </div>
  );
}
