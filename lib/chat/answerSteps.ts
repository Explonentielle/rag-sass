import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

// Étapes d'IA d'une réponse, réglables par corpus (roadmap V2 P3.36, colonne `answer_steps`, migration 0086).

/** Tri des résultats par l'IA : toujours, sauté quand les critères du catalogue ont trouvé les produits, ou jamais. */
export type SortStep = 'always' | 'auto' | 'never';
/** Réflexion avant de rédiger ; auto : seulement si aucun outil n'est actif. */
export type ThinkStep = 'auto' | 'on' | 'off';

export interface AnswerSteps {
  sort: SortStep;
  think: ThinkStep;
}

export type AnswerProfileId = 'fast' | 'balanced' | 'precise';

export const ANSWER_PROFILES: { id: AnswerProfileId; label: string; description: string; steps: AnswerSteps }[] = [
  { id: 'fast', label: 'Rapide', description: 'Produits simples à choisir : vêtements, décoration, accessoires.', steps: { sort: 'auto', think: 'off' } },
  { id: 'balanced', label: 'Équilibré', description: 'Convient à la plupart des corpus.', steps: { sort: 'always', think: 'auto' } },
  { id: 'precise', label: 'Précis', description: 'Calculs et chiffrages : matériaux, quantités, devis.', steps: { sort: 'always', think: 'on' } },
];

export const DEFAULT_ANSWER_STEPS: AnswerSteps = ANSWER_PROFILES[1].steps;

export const SORT_OPTIONS: { value: SortStep; label: string; hint: string }[] = [
  { value: 'always', label: 'Toujours', hint: 'L’IA relit chaque résultat trouvé et écarte le hors sujet.' },
  { value: 'auto', label: 'Si nécessaire', hint: 'Étape sautée quand les critères du catalogue (taille, prix, couleur…) ont trouvé les produits. Sans catalogue, elle a toujours lieu.' },
  { value: 'never', label: 'Jamais', hint: 'Plus rapide, mais des extraits hors sujet peuvent servir à répondre, et les questions sans réponse ne sont presque plus repérées.' },
];

export const THINK_OPTIONS: { value: ThinkStep; label: string; hint: string }[] = [
  { value: 'on', label: 'Toujours', hint: 'L’IA réfléchit avant d’écrire : utile pour un calcul, plus lent et plus coûteux en crédits.' },
  { value: 'auto', label: 'Automatique', hint: 'L’IA réfléchit, sauf si une capacité est active dans le chat (prospects, emails, agenda…).' },
  { value: 'off', label: 'Jamais', hint: 'L’IA écrit tout de suite.' },
];

/** Réglage reçu d'un écran ou d'un outil ; null s'il est invalide. */
export function parseAnswerSteps(raw: unknown): AnswerSteps | null {
  const { sort, think } = (raw ?? {}) as Record<string, unknown>;
  const sortStep = SORT_OPTIONS.find((o) => o.value === sort)?.value;
  const thinkStep = THINK_OPTIONS.find((o) => o.value === think)?.value;
  return sortStep && thinkStep ? { sort: sortStep, think: thinkStep } : null;
}

/** Profil correspondant exactement à ces étapes ; null : réglage personnalisé. */
export function answerProfile(steps: AnswerSteps): AnswerProfileId | null {
  return ANSWER_PROFILES.find((p) => p.steps.sort === steps.sort && p.steps.think === steps.think)?.id ?? null;
}

/** Étapes d'un corpus ; Équilibré si rien n'est réglé ou si la lecture échoue : la réponse ne doit pas en dépendre. */
export async function loadAnswerSteps(client: SupabaseClient<Database>, chatbotId: string): Promise<AnswerSteps> {
  try {
    const { data } = await client.from('chatbots').select('answer_steps').eq('id', chatbotId).maybeSingle();
    return parseAnswerSteps(data?.answer_steps) ?? DEFAULT_ANSWER_STEPS;
  } catch {
    return DEFAULT_ANSWER_STEPS;
  }
}
