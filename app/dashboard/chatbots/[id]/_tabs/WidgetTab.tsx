import { headers } from 'next/headers';
import InstallGuide from '@/components/InstallGuide';
import type { TabProps } from './shared';

// Onglet Installer (roadmap V2 P6.22) : seulement la mise en ligne. L'apparence est dans Personnaliser,
// fiches produit, fichiers et dictée des visiteurs dans Capacités.
export default async function WidgetTab({ chatbot }: TabProps) {
  // Même adresse que les exemples de l'aide (app/dashboard/docs/page.tsx).
  const origin = process.env.APP_URL?.replace(/\/$/, '') ?? `https://${(await headers()).get('host') ?? 'votre-domaine.com'}`;

  return (
    <InstallGuide
      chatbotId={chatbot.id}
      origin={origin}
      initialIsPublic={chatbot.is_public}
      initialAllowedOrigins={chatbot.allowed_origins}
    />
  );
}
