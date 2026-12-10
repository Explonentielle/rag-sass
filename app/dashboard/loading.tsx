import { PageSkeleton } from '@/components/ui/Skeleton';

// Affiché par Next pendant le chargement d'une page du tableau de bord : la
// barre latérale reste en place, seule la zone de contenu montre sa forme.
export default function DashboardLoading() {
  return <PageSkeleton />;
}
