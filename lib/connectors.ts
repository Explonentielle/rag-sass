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
  /** Droits demandés à la connexion. */
  features?: ('files' | 'calendar')[];
  /** Où s'en servir une fois connecté. */
  usage?: string;
}

export const CONNECTORS: ConnectorDef[] = [
  {
    id: 'google_drive',
    name: 'Google Drive',
    description: 'Importez des fichiers Drive dans un corpus. Ils sont relus chaque jour et mis à jour quand ils changent.',
    category: 'Documents',
    status: 'beta',
    provider: 'google',
    features: ['files'],
    usage: 'Onglet Connaissances d’un corpus',
  },
  {
    id: 'google_calendar',
    name: 'Google Agenda',
    description:
      'Votre chatbot de site vérifie vos disponibilités et transmet les demandes de rendez-vous, sans rien réserver à votre place.',
    category: 'Agenda',
    status: 'beta',
    provider: 'google',
    features: ['files', 'calendar'],
    usage: 'Onglet Capacités d’un chatbot de site',
  },
  {
    id: 'microsoft',
    name: 'Microsoft 365',
    description: 'Fichiers OneDrive à importer dans un corpus, et agenda Outlook pour les demandes de rendez-vous.',
    category: 'Documents',
    status: 'beta',
    provider: 'microsoft',
    features: ['files', 'calendar'],
    usage: 'Onglets Connaissances et Capacités',
  },
  {
    id: 'notion',
    name: 'Notion',
    description: 'Vos pages Notion comme source de connaissances, relues chaque jour. Vous choisissez les pages partagées.',
    category: 'Documents',
    status: 'beta',
    provider: 'notion',
    usage: 'Onglet Connaissances d’un corpus',
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    description: 'Importez des fichiers Dropbox dans un corpus. Ils sont relus chaque jour et mis à jour quand ils changent.',
    category: 'Documents',
    status: 'beta',
    provider: 'dropbox',
    usage: 'Onglet Connaissances d’un corpus',
  },
  {
    id: 'webhook',
    name: 'CRM, Zapier, Make',
    description: 'Chaque nouveau prospect qualifié par votre chatbot de site part vers votre outil, via un webhook signé.',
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
    description: 'Votre chatbot répond à vos clients sur WhatsApp, avec les mêmes documents que sur votre site.',
    category: 'Messagerie',
    status: 'planned',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    description: 'Votre chatbot joignable sur Telegram, sans configuration technique.',
    category: 'Messagerie',
    status: 'planned',
  },
  {
    id: 'slack',
    name: 'Slack et Teams',
    description: "Interrogez l'assistant de votre équipe directement depuis votre messagerie interne.",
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
