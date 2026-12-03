import type { ChatbotUseCase } from '@/types/database';

// Visibilité d'un corpus : public (widget sur un site) ou privé (équipe).
// En base, c'est son `use_case` qui porte ce mode ('site_widget' public,
// 'second_cerveau' privé), et lib/chat/publicChatAccess.ts n'ouvre l'accès anonyme
// qu'à un 'site_widget'. Un analyseur de documents reste toujours privé.

export type CorpusVisibility = 'public' | 'private';

export function isCorpusVisibility(value: unknown): value is CorpusVisibility {
  return value === 'public' || value === 'private';
}

export function visibilityOf(useCase: ChatbotUseCase): CorpusVisibility {
  return useCase === 'site_widget' ? 'public' : 'private';
}

export type VisibilityChange =
  | { ok: true; update: { use_case: ChatbotUseCase; is_public: boolean } | null }
  | { ok: false; error: string };

/**
 * Décide si le passage à `target` est permis. Passer en public est refusé
 * quand le corpus contient des données internes sensibles : un analyseur
 * (pièces administratives) ou des enregistrements de réunion. Le widget
 * n'est jamais publié automatiquement : il le sera depuis l'onglet Widget.
 */
export function planVisibilityChange(
  current: { useCase: ChatbotUseCase; audioDocuments: number },
  target: CorpusVisibility
): VisibilityChange {
  if (visibilityOf(current.useCase) === target) return { ok: true, update: null };

  if (target === 'private') {
    return { ok: true, update: { use_case: 'second_cerveau', is_public: false } };
  }

  if (current.useCase === 'paperwork_digitizer') {
    return {
      ok: false,
      error:
        "Un analyseur de documents contient des pièces internes et reste privé. Créez un corpus « Chatbot de site » pour répondre à vos visiteurs.",
    };
  }
  if (current.audioDocuments > 0) {
    const n = current.audioDocuments;
    return {
      ok: false,
      error: `Ce corpus contient ${n} enregistrement${n > 1 ? 's' : ''} audio, qui ne doi${n > 1 ? 'vent' : 't'} pas être accessible${n > 1 ? 's' : ''} aux visiteurs. Supprimez-l${n > 1 ? 'es' : 'e'} ou créez un corpus séparé pour votre site.`,
    };
  }
  return { ok: true, update: { use_case: 'site_widget', is_public: false } };
}
