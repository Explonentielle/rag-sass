/** Écarte ou rétablit une question sans réponse (côté navigateur) ; rend le message d'erreur, ou null. */
export async function setQuestionIgnored(chatbotId: string, question: string, ignored: boolean): Promise<string | null> {
  const res = await fetch(`/api/chatbots/${chatbotId}/ignored-questions`, {
    method: ignored ? 'POST' : 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  }).catch(() => null);
  if (res?.ok) return null;
  return (await res?.json().catch(() => null))?.error ?? 'L’enregistrement a échoué. Réessayez.';
}
