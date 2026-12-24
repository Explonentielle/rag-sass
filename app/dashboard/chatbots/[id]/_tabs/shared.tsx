import type { Database, OrgPlan } from '@/types/database';
import { SectionHeading } from '@/components/ui/Page';
import { InfoTip } from '@/components/ui/InfoTip';
import type { ListView } from '@/lib/documents/listView';

export type ChatbotRow = Database['public']['Tables']['chatbots']['Row'];

export interface TabProps {
  chatbot: ChatbotRow;
  plan: OrgPlan | null;
  /** Recherche, taille et page des listes de l'onglet Connaissances (roadmap V2 P6.8), lues dans l'adresse. */
  lists?: { tab: string; products: ListView; others: ListView; trash: ListView };
}

/** En-tête commun d'un bloc de réglages à l'intérieur d'un onglet. */
export function TabSection({
  title,
  description,
  children,
  id,
  help,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
  /** Texte de la bulle « i » à côté du titre. */
  help?: React.ReactNode;
}) {
  return (
    <section id={id} className="space-y-4">
      <SectionHeading title={help ? <>{title}<InfoTip label={title}>{help}</InfoTip></> : title} description={description} />
      {children}
    </section>
  );
}
