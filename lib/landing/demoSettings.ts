import type { SupabaseClient } from '@supabase/supabase-js';
import type { CatalogField, Database } from '@/types/database';
import { logWarn } from '@/lib/logger';

// Réglages d'un corpus de démo montrés en lecture seule sur /demos (modale « Voir les réglages ») :
// lus en direct sur le corpus, seulement pour les identifiants de PUBLIC_DEMOS.

const FIELD_TYPES: Record<CatalogField['type'], string> = {
  texte: 'Texte',
  liste: 'Liste de valeurs',
  nombre: 'Nombre',
  prix: 'Prix',
  duree: 'Durée',
  lieu: 'Lieu',
  date: 'Date',
};

const MAX_EXAMPLES = 6;

export interface DemoSettings {
  behavior: string;
  fields: { label: string; type: string; examples: string[] }[];
  productCount: number;
  guides: string[];
  options: { label: string; on: boolean }[];
}

export async function loadDemoSettings(admin: SupabaseClient<Database>, corpusId: string): Promise<DemoSettings | null> {
  const [{ data: bot, error: botError }, { data: docs, error: docsError }] = await Promise.all([
    admin.from('chatbots').select('*').eq('id', corpusId).maybeSingle(),
    admin.from('documents').select('filename, source_provider').eq('chatbot_id', corpusId),
  ]);
  if (botError || docsError || !bot) {
    logWarn('demos.settings_failed', { corpusId, error: botError?.message ?? docsError?.message ?? 'introuvable' });
    return null;
  }
  const rows = docs ?? [];
  return {
    behavior: bot.system_prompt_template,
    fields: ((bot.catalog_fields ?? []) as CatalogField[]).map((f) => ({
      label: f.label,
      type: `${FIELD_TYPES[f.type] ?? f.type}${f.unit ? ` (${f.unit})` : ''}`,
      examples: f.examples.slice(0, MAX_EXAMPLES),
    })),
    productCount: rows.filter((d) => d.source_provider === 'catalog').length,
    guides: rows
      .filter((d) => d.source_provider !== 'catalog')
      .map((d) => d.filename.replace(/\.md$/i, ''))
      .sort((a, b) => a.localeCompare(b, 'fr')),
    options: [
      { label: 'Fiches produit sous les réponses (image, prix, lien)', on: bot.show_product_cards },
      { label: 'Qualification des prospects', on: bot.allow_lead_qualification },
      { label: 'Demande de rappel transmise par email', on: bot.allow_email_tool },
      { label: 'Envoi de fichiers par le visiteur', on: bot.allow_visitor_uploads },
      { label: 'Dictée vocale', on: bot.allow_visitor_dictation },
    ],
  };
}
