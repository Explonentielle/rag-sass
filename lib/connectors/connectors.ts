import type { ConnectionProvider } from '@/types/database';

// Catalogue des connecteurs affiché sur la page Connecteurs (docs/roadmap.md
// item 80). Sûr côté navigateur.

export type ConnectorStatus = 'available' | 'beta' | 'development' | 'planned';

export interface ConnectorDef {
  id: string;
  name: string;
  description: string;
  category: 'Documents' | 'Agenda' | 'Messagerie' | 'Ventes';
  status: ConnectorStatus;
  /** Compte à connecter, pour les connecteurs branchables. */
  provider?: ConnectionProvider;
  /** Où s'en servir une fois connecté. */
  usage?: string;
}

export const CONNECTORS: ConnectorDef[] = [
  {
    id: 'google',
    name: 'Google Drive et Agenda',
    description:
      'Importez des fichiers Drive, enregistrez-y vos documents générés, et laissez vos corpus consulter votre agenda ou y créer des rendez-vous.',
    category: 'Documents',
    status: 'beta',
    provider: 'google',
    usage: 'Connaissances et Capacités d’un corpus, documents générés, Actions',
  },
  {
    id: 'microsoft',
    name: 'Microsoft 365',
    description:
      'Fichiers OneDrive à importer ou pour enregistrer vos documents, agenda Outlook pour les disponibilités et les rendez-vous.',
    category: 'Documents',
    status: 'beta',
    provider: 'microsoft',
    usage: 'Connaissances et Capacités d’un corpus, documents générés, Actions',
  },
  {
    id: 'notion',
    name: 'Notion',
    description:
      'Vos pages Notion comme source de connaissances ou comme modèles de rédaction, et vos documents générés publiés en pages Notion.',
    category: 'Documents',
    status: 'beta',
    provider: 'notion',
    usage: 'Connaissances d’un corpus, documents générés',
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    description: 'Importez des fichiers Dropbox dans un corpus, mis à jour chaque jour, et enregistrez-y vos documents générés.',
    category: 'Documents',
    status: 'beta',
    provider: 'dropbox',
    usage: 'Connaissances d’un corpus, documents générés',
  },
  {
    id: 'webhook',
    name: 'CRM, Zapier, Make',
    description: 'Chaque nouveau prospect qualifié par votre widget part vers votre outil, via un webhook signé. À partir du palier PME.',
    category: 'Ventes',
    status: 'available',
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    description: 'Les prospects qualifiés créés directement comme contacts HubSpot, avec leurs réponses.',
    category: 'Ventes',
    status: 'planned',
  },
  {
    id: 'gmail',
    name: 'Gmail et Outlook (envoi)',
    description: 'Rappels, notifications et documents envoyés depuis votre propre adresse.',
    category: 'Messagerie',
    status: 'planned',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    description: 'Votre corpus répond à vos clients sur WhatsApp, avec les mêmes documents que sur votre site.',
    category: 'Messagerie',
    status: 'planned',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    description: 'Votre corpus joignable sur Telegram, sans configuration technique.',
    category: 'Messagerie',
    status: 'planned',
  },
  {
    id: 'slack',
    name: 'Slack et Teams',
    description: "Interrogez les corpus de votre équipe directement depuis votre messagerie interne.",
    category: 'Messagerie',
    status: 'planned',
  },
];

/** Connecteurs pour lesquels on recueille l'intérêt des utilisateurs. */
export function acceptsInterest(id: string): boolean {
  const connector = CONNECTORS.find((c) => c.id === id);
  return !!connector && (connector.status === 'development' || connector.status === 'planned');
}

export const CONNECTOR_STATUS_LABELS: Record<ConnectorStatus, string> = {
  available: 'Disponible',
  beta: 'Nouveau',
  development: 'En développement',
  planned: 'Prévu',
};
