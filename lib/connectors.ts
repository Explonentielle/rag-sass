// Catalogue des connecteurs affiché sur la page Connecteurs (docs/roadmap.md
// item 80). Sûr côté navigateur.

export type ConnectorStatus = 'available' | 'beta' | 'development' | 'planned';

export interface ConnectorDef {
  id: string;
  name: string;
  description: string;
  category: 'Documents' | 'Agenda' | 'Messagerie' | 'Ventes';
  status: ConnectorStatus;
}

export const CONNECTORS: ConnectorDef[] = [
  {
    id: 'google_drive',
    name: 'Google Drive',
    description: 'Importez des fichiers Drive dans un corpus. Ils sont relus chaque jour et mis à jour quand ils changent.',
    category: 'Documents',
    status: 'beta',
  },
  {
    id: 'webhook',
    name: 'CRM, Zapier, Make',
    description: 'Chaque nouveau prospect qualifié par votre chatbot de site part vers votre outil, via un webhook signé.',
    category: 'Ventes',
    status: 'available',
  },
  {
    id: 'google_calendar',
    name: 'Google Agenda',
    description: "Votre chatbot consulte vos disponibilités et transmet les demandes de rendez-vous, sans réserver à votre place.",
    category: 'Agenda',
    status: 'development',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    description: 'Rappels, notifications et documents envoyés depuis votre propre adresse.',
    category: 'Messagerie',
    status: 'planned',
  },
  {
    id: 'microsoft_365',
    name: 'Outlook et OneDrive',
    description: 'Les mêmes possibilités pour les comptes Microsoft 365 : fichiers, agenda et envoi d’emails.',
    category: 'Documents',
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
    id: 'slack',
    name: 'Slack et Teams',
    description: "Interrogez l'assistant de votre équipe directement depuis votre messagerie interne.",
    category: 'Messagerie',
    status: 'planned',
  },
  {
    id: 'notion',
    name: 'Notion',
    description: 'Vos pages Notion comme source de connaissances, gardées à jour.',
    category: 'Documents',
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
