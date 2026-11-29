import type { Database, OrgPlan } from '@/types/database';

export type ChatbotRow = Database['public']['Tables']['chatbots']['Row'];

export interface TabProps {
  chatbot: ChatbotRow;
  plan: OrgPlan | null;
}

/** En-tête commun d'un bloc de réglages à l'intérieur d'un onglet. */
export function TabSection({
  title,
  description,
  children,
  id,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="space-y-3">
      <div>
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {description && <p className="mt-1 max-w-3xl text-sm text-slate-500">{description}</p>}
      </div>
      {children}
    </section>
  );
}
