import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getLogoPublicUrl } from '@/lib/chat/chatbotLogo';
import { logWarn } from '@/lib/logger';

// Identité de marque de l'organisation (roadmap V2 P6.22, migration 0079) : reprise par chaque corpus qui n'a pas la
// sienne, réglage par réglage.

export interface OrgBrand {
  name: string | null;
  color: string | null;
  logoPath: string | null;
}

type BrandColumns = { brand_name?: string | null; brand_color?: string | null; brand_logo_path?: string | null };

/** Colonnes absentes (migration pas encore appliquée) : aucune marque. */
export function orgBrandOf(org: BrandColumns | null | undefined): OrgBrand {
  return { name: org?.brand_name ?? null, color: org?.brand_color ?? null, logoPath: org?.brand_logo_path ?? null };
}

/** Le corpus tel qu'il s'affiche : ses propres réglages d'abord, sinon ceux de l'organisation. */
export function withOrgBrand<T extends { bot_name: string | null; logo_path: string | null }>(chatbot: T, brand: OrgBrand): T {
  return { ...chatbot, bot_name: chatbot.bot_name || brand.name, logo_path: chatbot.logo_path || brand.logoPath };
}

export async function loadOrgBrand(supabase: SupabaseClient<Database>, organizationId: string): Promise<OrgBrand> {
  // Toutes les colonnes : celles de la marque peuvent ne pas encore exister.
  const { data, error } = await supabase.from('organizations').select('*').eq('id', organizationId).maybeSingle();
  if (error) logWarn('org_brand.load_failed', { organizationId, error: error.message });
  return orgBrandOf(data);
}

/** Pour les écrans de réglage : ce que le corpus reprend quand un champ est vide. */
export interface InheritedBrand {
  botName: string | null;
  color: string | null;
  logoUrl: string | null;
}

export function inheritedBrand(supabase: SupabaseClient<Database>, brand: OrgBrand): InheritedBrand {
  return { botName: brand.name, color: brand.color, logoUrl: getLogoPublicUrl(supabase, brand.logoPath) };
}

/** Dossier des logos d'une organisation ; un chemin ailleurs n'est jamais effacé au nom de cette organisation. */
export const brandLogoFolder = (organizationId: string) => `org-${organizationId}/`;

export function ownBrandLogo(organizationId: string, path: string | null | undefined): string | null {
  return path?.startsWith(brandLogoFolder(organizationId)) && !path.includes('..') ? path : null;
}
