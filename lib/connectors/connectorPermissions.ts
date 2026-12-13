import type { ConnectionProvider, ConnectorPermission } from '@/types/database';

// Droits qu'un administrateur choisit pour chaque compte connecté
// (docs/roadmap.md item 83). Sûr côté navigateur : libellés et règles pures,
// les droits demandés au fournisseur sont dans lib/connectors/oauthProviders.ts.

export const ALL_PERMISSIONS: ConnectorPermission[] = ['files_read', 'files_write', 'calendar_read', 'calendar_write'];

export interface PermissionDef {
  id: ConnectorPermission;
  label: string;
  description: string;
}

export const PROVIDER_PERMISSIONS: Record<ConnectionProvider, PermissionDef[]> = {
  google: [
    { id: 'files_read', label: 'Importer des fichiers Drive', description: 'Seulement les fichiers que vous choisissez.' },
    { id: 'files_write', label: 'Enregistrer des documents dans Drive', description: 'Dans un dossier « Corpus.ai ».' },
    { id: 'calendar_read', label: 'Consulter les disponibilités', description: 'Horaires occupés seulement, jamais le contenu.' },
    { id: 'calendar_write', label: 'Créer des rendez-vous', description: 'Réservations depuis le widget, actions, demandes au corpus.' },
  ],
  microsoft: [
    { id: 'files_read', label: 'Importer des fichiers OneDrive', description: 'Vous choisissez les fichiers à importer.' },
    { id: 'files_write', label: 'Enregistrer des documents dans OneDrive', description: 'Dans un dossier « Corpus.ai ».' },
    { id: 'calendar_read', label: 'Consulter les disponibilités Outlook', description: 'Horaires occupés seulement.' },
    { id: 'calendar_write', label: 'Créer des rendez-vous Outlook', description: 'Réservations depuis le widget, actions, demandes au corpus.' },
  ],
  notion: [
    { id: 'files_read', label: 'Importer des pages Notion', description: 'Pages partagées avec Corpus.ai, aussi utilisables comme modèles.' },
    { id: 'files_write', label: 'Créer des pages Notion', description: 'Vos documents générés, dans la page ou la base de votre choix.' },
  ],
  dropbox: [
    { id: 'files_read', label: 'Importer des fichiers Dropbox', description: 'Vous choisissez les fichiers à importer.' },
    { id: 'files_write', label: 'Enregistrer des documents dans Dropbox', description: 'Dans un dossier « Corpus.ai ».' },
  ],
};

export const PERMISSION_SHORT_LABELS: Record<ConnectorPermission, string> = {
  files_read: 'Importer',
  files_write: 'Enregistrer',
  calendar_read: 'Disponibilités',
  calendar_write: 'Créer des rendez-vous',
};

export function isConnectorPermission(value: unknown): value is ConnectorPermission {
  return typeof value === 'string' && (ALL_PERMISSIONS as string[]).includes(value);
}

/**
 * Droits demandés, nettoyés : seulement ceux que propose le fournisseur, et
 * créer des rendez-vous implique de consulter les disponibilités (vérifier
 * qu'un créneau est libre avant de le réserver).
 */
export function normalizePermissions(provider: ConnectionProvider, requested: unknown[]): ConnectorPermission[] {
  const offered = new Set(PROVIDER_PERMISSIONS[provider].map((p) => p.id));
  const wanted = new Set(requested.filter(isConnectorPermission).filter((p) => offered.has(p)));
  if (wanted.has('calendar_write')) wanted.add('calendar_read');
  return ALL_PERMISSIONS.filter((p) => wanted.has(p));
}

export function permissionLabel(provider: ConnectionProvider, permission: ConnectorPermission): string {
  return PROVIDER_PERMISSIONS[provider].find((p) => p.id === permission)?.label ?? PERMISSION_SHORT_LABELS[permission];
}
