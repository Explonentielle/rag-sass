// Onglet « Aperçu » d'un corpus (roadmap V2 P6.49) : règles d'affichage, sans accès aux données.

import type { CorpusKind } from '@/lib/ai/corpusModels';
import type { QuestionCount } from '@/lib/chat/chatbotStats';

export interface CorpusStep {
  tab: 'connaissances' | 'utiliser' | 'apparence' | 'widget';
  title: string;
  detail: string;
  action: string;
  done: boolean;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

/** Étapes d'un corpus public avant sa mise en ligne ; la dernière reste à faire tant que ses étapes sont affichées. */
export function corpusSteps(state: { documents: number; conversations: number; welcomed: boolean }): CorpusStep[] {
  const { documents, conversations, welcomed } = state;
  return [
    {
      tab: 'connaissances',
      title: 'Ajouter vos contenus',
      detail: documents > 0 ? `${plural(documents, 'contenu lu', 'contenus lus')}` : 'Vos pages, vos documents ou votre catalogue',
      action: 'Ajouter',
      done: documents > 0,
    },
    {
      tab: 'utiliser',
      title: 'Poser une première question',
      detail: conversations > 0 ? plural(conversations, 'conversation d’essai', 'conversations d’essai') : 'Pour vérifier les réponses avant vos visiteurs',
      action: 'Tester',
      done: conversations > 0,
    },
    {
      tab: 'apparence',
      title: 'Écrire l’accueil et les questions proposées',
      detail: welcomed ? 'Modifiables à tout moment' : 'C’est la première chose que voient vos visiteurs',
      action: 'Personnaliser',
      done: welcomed,
    },
    { tab: 'widget', title: 'L’installer sur votre site', detail: 'Une ligne à coller, ou à envoyer à votre développeur', action: 'Installer', done: false },
  ];
}

const COUNTS = ['', 'Plus qu’une étape', 'Encore deux étapes', 'Encore trois étapes', 'Encore quatre étapes'];

export function stepsTitle(steps: CorpusStep[]): string {
  return `${COUNTS[steps.filter((s) => !s.done).length]} avant la mise en ligne`;
}

/** Sites où le widget est autorisé, avec et sans « www » réunis, adresses locales écartées. */
export function onlineLabel(origins: string[] | null): string {
  const hosts = new Set<string>();
  for (const origin of origins ?? []) {
    const host = URL.canParse(origin) ? new URL(origin).hostname.replace(/^www\./, '') : '';
    if (host && host !== 'localhost' && host !== '127.0.0.1') hosts.add(host);
  }
  const [first] = hosts;
  if (!first) return 'En ligne';
  return hosts.size === 1 ? `En ligne sur ${first}` : `En ligne sur ${first} et ${plural(hosts.size - 1, 'autre site', 'autres sites')}`;
}

/** « 10 fois, dernière le 28 déc. », ou la date seule. */
export function questionDetail(q: QuestionCount): string {
  const day = new Date(q.lastAskedAt).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });
  return q.count > 1 ? `${q.count.toLocaleString('fr-FR')} fois, dernière le ${day}` : day;
}

/** Où traiter les questions sans réponse : l'aperçu, ou les statistiques tant qu'un corpus public n'est pas en ligne ; une analyse n'a ni l'un ni l'autre. */
export function unansweredLink(corpus: { id: string; kind: CorpusKind; isPublic: boolean }): { href: string; canAnswer: boolean } {
  const base = `/dashboard/chatbots/${corpus.id}`;
  if (corpus.kind === 'analyse') return { href: `${base}?tab=conversations`, canAnswer: false };
  if (corpus.kind === 'site' && !corpus.isPublic) return { href: `${base}?tab=statistiques#sans-reponse`, canAnswer: true };
  return { href: `${base}?tab=apercu#manque-titre`, canAnswer: true };
}

/** Où lire les réponses jugées pas utiles. */
export function downvotedLink(corpus: { id: string; kind: CorpusKind }): string {
  return `/dashboard/chatbots/${corpus.id}?tab=${corpus.kind === 'analyse' ? 'conversations' : 'statistiques#pas-utiles'}`;
}

export const ANSWER_PREFIX = 'Réponse - ';

/** Nom du document créé en répondant à une question : le même pour une même question, ce qui permet de la retirer de la liste. */
export function answerFilename(question: string): string {
  const clean = question.replace(/[\\/:*?"<>|«»\s]+/g, ' ').trim().slice(0, 90).trim();
  return `${ANSWER_PREFIX}${clean}.md`;
}

export function answerContent(question: string, answer: string): string {
  return `# ${question.replace(/\s+/g, ' ').trim()}\n\n${answer.trim()}\n`;
}
