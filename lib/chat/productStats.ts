import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { hasContactDetails } from '@/lib/agent/toolGuards';
import { decryptText } from '@/lib/crypto';
import { logWarn } from '@/lib/logger';
import { STATS_WINDOW_DAYS } from '@/lib/chat/chatbotStats';

// Résultats commerciaux du widget (roadmap V2 P6.34, migration 0082) : produits proposés, clics vers leurs fiches, coordonnées laissées.

type Client = SupabaseClient<Database>;

const PAGE = 1000;
const MAX_ROWS = 20_000;
const TOP_PRODUCTS = 10;

export interface ProductCount {
  product: string;
  shown: number;
  clicks: number;
}

export interface SalesResults {
  shown: number;
  clicks: number;
  top: ProductCount[];
  /** Conversations où le visiteur a laissé un email ou un téléphone ; null si la lecture échoue. */
  contacts: number | null;
}

/** Compte des produits proposés ou cliqués ; meilleur effort, la réponse au visiteur n'en dépend jamais. */
export async function recordProductStats(admin: Client, chatbotId: string, products: string[], kind: 'shown' | 'click'): Promise<void> {
  if (products.length === 0) return;
  const { error } = await admin.rpc('product_stats_hit', { p_chatbot_id: chatbotId, p_products: products, p_kind: kind });
  if (error) logWarn('product_stats.record_failed', { chatbotId, kind, error: error.message });
}

export function summarizeProducts(rows: ProductCount[]): Pick<SalesResults, 'shown' | 'clicks' | 'top'> {
  const byProduct = new Map<string, ProductCount>();
  let shown = 0;
  let clicks = 0;
  for (const row of rows) {
    shown += row.shown;
    clicks += row.clicks;
    const total = byProduct.get(row.product) ?? { product: row.product, shown: 0, clicks: 0 };
    total.shown += row.shown;
    total.clicks += row.clicks;
    byProduct.set(row.product, total);
  }
  const top = [...byProduct.values()]
    .sort((a, b) => b.clicks - a.clicks || b.shown - a.shown || a.product.localeCompare(b.product, 'fr'))
    .slice(0, TOP_PRODUCTS);
  return { shown, clicks, top };
}

async function countContacts(supabase: Client, chatbotId: string, since: string): Promise<number | null> {
  const conversations = new Set<string>();
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await supabase
      .from('leads')
      .select('id, conversation_id, contact')
      .eq('chatbot_id', chatbotId)
      .gte('created_at', since)
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) {
      logWarn('product_stats.contacts_failed', { chatbotId, error: error.message });
      return null;
    }
    for (const row of data ?? []) if (hasContactDetails(decryptText(row.contact))) conversations.add(row.conversation_id ?? row.id);
    if ((data ?? []).length < PAGE) break;
  }
  return conversations.size;
}

/** Résultats sur la période (la RLS du client s'applique) ; null si le suivi n'est pas lisible (migration absente). */
export async function loadSalesResults(
  supabase: Client,
  chatbotId: string,
  days = STATS_WINDOW_DAYS,
  now: Date = new Date()
): Promise<SalesResults | null> {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const rows: ProductCount[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await supabase
      .from('product_stats')
      .select('product, shown, clicks')
      .eq('chatbot_id', chatbotId)
      .gte('day', since.slice(0, 10))
      .order('day', { ascending: false })
      .order('product')
      .range(from, from + PAGE - 1);
    if (error) {
      logWarn('product_stats.load_failed', { chatbotId, error: error.message });
      return null;
    }
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) break;
  }
  return { ...summarizeProducts(rows), contacts: await countContacts(supabase, chatbotId, since) };
}
