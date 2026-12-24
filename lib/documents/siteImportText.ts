import type { SiteImportSummary } from '@/lib/documents/siteImports';

// Sans dépendance serveur : importé aussi par components/SiteImportProgress.tsx.

export function isSiteImportActive(status: SiteImportSummary['status']): boolean {
  return status === 'queued' || status === 'running';
}

const pages = (n: number) => `${n} page${n > 1 ? 's' : ''}`;

/** Où en est un import de pages, en une phrase. */
export function describeSiteImport(s: SiteImportSummary): string {
  const failed = s.failed_count > 0 ? ` ${pages(s.failed_count)} en échec : le détail est dans la liste des documents.` : '';
  const added = `${pages(s.added_count)} ajoutée${s.added_count > 1 ? 's' : ''} sur ${s.total}`;
  if (s.status === 'queued') return `Import de ${pages(s.total)} en attente.`;
  if (s.status === 'running') return `Import en cours : ${s.processed} sur ${pages(s.total)}.${failed}`;
  if (s.status === 'cancelled') return `Import arrêté : ${added}.${failed}`;
  if (s.status === 'error') return `Import interrompu : ${added}. ${s.error_message ?? ''}`.trim() + failed;
  return `Import terminé : ${added}.${failed}`;
}
