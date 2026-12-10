// Squelettes de chargement : la forme de la page s'affiche tout de suite, son
// contenu arrive ensuite, plutôt qu'un écran figé ou un rond qui tourne.

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-slate-200/70 ${className}`} />;
}

/** Contenu d'un onglet ou d'une page : quelques blocs de la forme habituelle. */
export function ContentSkeleton() {
  return (
    <div className="space-y-8" role="status" aria-label="Chargement">
      {[0, 1].map((i) => (
        <div key={i} className="space-y-3">
          <SkeletonBlock className="h-5 w-48" />
          <SkeletonBlock className="h-4 w-full max-w-xl" />
          <SkeletonBlock className="h-28 w-full" />
        </div>
      ))}
    </div>
  );
}

/** Page du tableau de bord : titre, puis contenu. */
export function PageSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Chargement">
      <div className="space-y-2">
        <SkeletonBlock className="h-4 w-24" />
        <SkeletonBlock className="h-8 w-72" />
      </div>
      <SkeletonBlock className="h-10 w-full" />
      <ContentSkeleton />
    </div>
  );
}
