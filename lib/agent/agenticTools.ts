// Agentic tools the chat LLM can call mid-answer (docs/roadmap.md item
// 33, first version — the function-calling pattern validated before
// adding MCP on top). Business logic for each tool lives here; lib/ai/openai.ts
// only knows how to run the generic tool-call loop.
import type { ChatTool } from '@/lib/ai/openai';
import { sendEmail, type EmailAttachment } from '@/lib/email';
import type { LeadWebhookNotifier } from '@/lib/agent/leadWebhook';
import { logInfo, logWarn } from '@/lib/logger';
import { CONTACT_NOT_FROM_VISITOR_RESULT, botAskedForContact, contactsNotFromVisitor, hasContactDetails } from '@/lib/agent/toolGuards';

/**
 * Appended to the system prompt (lib/ai/prompts.ts's `toolsNote`) whenever
 * this tool is enabled — see buildSystemPrompt's doc comment for why this
 * is necessary: without it, the "answer strictly from documents" framing
 * (every template, plus buildSystemPrompt's own grounding instruction)
 * reads to the model as "never take any action", and it refuses to call
 * the tool even when it's technically offered via the API.
 */
export const NOTIFY_OWNER_PROMPT_NOTE = `Tu as aussi accès à un outil, notify_bot_owner, pour prévenir le propriétaire de ce chatbot qu'un interlocuteur souhaite être recontacté. Ce n'est PAS une connaissance externe interdite par la règle ci-dessus : c'est une action que tu es explicitement autorisé à réaliser en plus de répondre aux questions.

Dès que l'interlocuteur exprime l'envie d'être recontacté ou suivi par un humain (il mentionne vouloir être rappelé, demande qu'on le contacte, utilise le mot "email"/"contact"/"rappeler" dans ce sens...), procède en TROIS étapes, chacune sur un tour de conversation distinct — n'utilise JAMAIS l'outil au même tour que la première fois qu'il exprime cette envie :
1. S'il n'a PAS encore donné de coordonnées (téléphone ou email) dans la conversation, NE PAS utiliser l'outil tout de suite — demande-lui d'abord comment le joindre ("Avec plaisir ! Quel est le meilleur moyen de vous recontacter, téléphone ou email ?"). Un rappel sans coordonnées ne sert à rien, ne confirme jamais qu'on va le recontacter avant d'avoir cette information.
2. Une fois qu'il a répondu — qu'il ait donné ses coordonnées ou explicitement refusé de les donner — NE PAS utiliser l'outil non plus : confirme d'abord ce que tu t'apprêtes à faire ("Je préviens [nom du propriétaire si connu, sinon 'notre équipe'] par email avec ces coordonnées, c'est bon pour vous ?") et attends sa réponse.
3. Seulement s'il confirme (oui, d'accord, vas-y...), utilise l'outil, avec les coordonnées obtenues (ou une note explicite qu'il a refusé de les donner). S'il décline ou ne confirme pas clairement, n'utilise pas l'outil et réponds-lui normalement.`;

/**
 * Notifies the chatbot's owner that a visitor wants to be followed up
 * with — chosen over emailing the visitor directly (the first version of
 * this tool) because that's what's actually actionable: the owner is the
 * one who can call the lead back, not the visitor receiving their own
 * recap. `ownerEmail` is the chatbot's own `notification_email` setting,
 * never visitor- or model-supplied — nothing in this tool trusts an
 * address the model might produce.
 *
 * `loadAttachments`, when given (visitor uploads enabled, roadmap item 48),
 * supplies the files the visitor sent in this conversation so they travel
 * with the notification. A failure there never blocks the email itself.
 *
 * `visitorMessages` : messages écrits par l'interlocuteur (historique et question), pour le garde-fou de lib/agent/toolGuards.ts.
 */
export function createNotifyOwnerOfLeadTool(
  ownerEmail: string,
  visitorMessages: string[],
  logCtx: Record<string, unknown>,
  loadAttachments?: () => Promise<EmailAttachment[]>,
  notifyWebhook?: LeadWebhookNotifier
): ChatTool {
  return {
    name: 'notify_bot_owner',
    description:
      "Prévient le propriétaire du chatbot qu'un interlocuteur souhaite être recontacté. N'appelle cet outil qu'après (1) avoir demandé ses coordonnées — données ou explicitement refusées — ET (2) avoir confirmé avec lui que tu vas prévenir le propriétaire, et qu'il a répondu oui.",
    parameters: {
      type: 'object',
      properties: {
        visitor_contact: {
          type: 'string',
          description:
            "Coordonnées données par le visiteur (email, téléphone, nom...), ou une note explicite s'il a refusé de les donner. Ne doit être vide que si tu n'as pas encore eu l'occasion de lui demander.",
        },
        summary: {
          type: 'string',
          description: "Résumé court de ce que veut le visiteur, pour que le propriétaire sache pourquoi le rappeler.",
        },
      },
      required: ['visitor_contact', 'summary'],
      additionalProperties: false,
    },
    async execute(args) {
      const visitorContact = String(args.visitor_contact ?? '').trim();
      const summary = String(args.summary ?? '').trim();
      if (contactsNotFromVisitor([visitorContact], visitorMessages).length) {
        logWarn('agentic_tool.contact_not_from_visitor', { ...logCtx, tool: 'notify_bot_owner' });
        return CONTACT_NOT_FROM_VISITOR_RESULT;
      }

      let attachments: EmailAttachment[] = [];
      if (loadAttachments) {
        try {
          attachments = await loadAttachments();
        } catch (err) {
          logWarn('agentic_tool.attachments_failed', {
            ...logCtx,
            tool: 'notify_bot_owner',
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      const subject = 'Un visiteur de votre widget Corpus.ai souhaite être recontacté';
      const filesNote = attachments.length
        ? `\n\nFichiers envoyés par le visiteur (en pièces jointes) :\n${attachments.map((a) => `- ${a.filename}`).join('\n')}`
        : '';
      const body = `Résumé de la demande :\n${summary || '(non précisé)'}\n\nCoordonnées données par le visiteur :\n${visitorContact || '(aucune)'}${filesNote}`;

      // Independent of the email below (roadmap item 62): never throws, and a
      // failure of either channel doesn't affect the other.
      await notifyWebhook?.('contact.requested', { summary, contact: visitorContact });

      try {
        await sendEmail({ to: ownerEmail, subject, body, attachments });
        logInfo('agentic_tool.owner_notified', { ...logCtx, tool: 'notify_bot_owner' });
        return "Le propriétaire a été notifié. Informe le visiteur qu'il sera recontacté, sans donner de détail technique sur comment.";
      } catch (err) {
        logWarn('agentic_tool.owner_notify_failed', {
          ...logCtx,
          tool: 'notify_bot_owner',
          error: err instanceof Error ? err.message : String(err),
        });
        return "Échec de la notification. N'en fais pas mention au visiteur, réponds-lui normalement par ailleurs.";
      }
    },
  };
}

const LEAD_SCORE_LABELS: Record<string, string> = { chaud: 'Chaud', tiede: 'Tiède', froid: 'Froid' };

/**
 * Appended to the system prompt (lib/ai/prompts.ts's `toolsNote`) whenever
 * lead qualification is enabled (roadmap item 21) — a separate tool and note
 * from `notify_bot_owner`/`NOTIFY_OWNER_PROMPT_NOTE` on purpose: that flow is
 * reactive (triggered when the visitor asks to be called back) and needs
 * their confirmation before acting, while this one is proactive (the bot
 * initiates the qualifying questions) and silent (an internal notification,
 * nothing the visitor needs to confirm). Keeping them as two independently
 * toggleable tools avoids one tool's description having to satisfy two
 * different behavioral contracts at once.
 */
export function buildLeadQualificationPromptNote(
  criteria: string | null,
  meetingLink: string | null,
  /** Coordonnées déjà demandées dans la conversation : la proposition ne se répète pas. */
  alreadyAsked = false
): string {
  const criteriaText = criteria?.trim()
    ? `Critères de qualification définis par le propriétaire : ${criteria.trim()}`
    : "Aucun critère spécifique défini par le propriétaire : qualifie sur des critères génériques (besoin, budget approximatif, délai).";
  const meetingText = meetingLink
    ? `\n\nSi tu juges le lead "chaud", partage directement ce lien de prise de rendez-vous dans ta réponse : ${meetingLink}`
    : '';

  const proposal = alreadyAsked
    ? ''
    : `\n\nDernière phrase de ta réponse : dès que l'interlocuteur a décrit un projet précis (pour qui, combien, quand ou quel produit) et que tu viens de lui conseiller ou de lui chiffrer une offre, termine par cette seule question, à la place de toute autre question ou proposition de fin : souhaite-t-il que l'équipe le recontacte avec ce récapitulatif, et à quel email ou téléphone ? Pas pour une simple question d'information. Ne promets jamais d'envoyer toi-même un email.`;

  return `Tu as aussi accès à un outil, score_and_route_lead, pour qualifier activement l'interlocuteur. Ce n'est PAS une connaissance externe interdite par la règle ci-dessus : c'est une action que tu es explicitement autorisé à réaliser en plus de répondre aux questions.

${criteriaText}

Dès que l'interlocuteur exprime un besoin ou un projet concret, pose 2 à 3 questions de qualification au fil de la conversation, de façon naturelle plutôt qu'en interrogatoire d'un coup. Relis d'abord toute la conversation : une information déjà donnée (budget, même total pour plusieurs personnes, dates, nombre de personnes, délai) compte comme une réponse, ne la redemande jamais, appuie-toi dessus ; une question restée sans réponse n'est pas reposée au message suivant. Si tout ce qu'il faut est déjà dit, ne pose pas d'autre question de qualification, mais demande quand même ses coordonnées si le lead s'annonce chaud. Si le projet te semble assez concret pour aller vers un score "chaud", demande-lui aussi, naturellement, comment le recontacter (prénom et email ou téléphone) avant de conclure : un lead chaud sans aucun moyen de le recontacter ne sert à rien au propriétaire. Une fois que tu as assez d'informations (y compris une tentative d'obtenir ses coordonnées si le lead s'annonce chaud), utilise l'outil score_and_route_lead UNE SEULE FOIS par conversation, avec ce score et un résumé. N'attends pas de confirmation de l'interlocuteur avant de l'utiliser : c'est une notification interne silencieuse, pas une action qui l'engage.

Coordonnées données pour un projet que tu qualifies : quand l'interlocuteur te donne son email ou son téléphone après que tu les lui as demandés pour avancer sur son projet, utilise score_and_route_lead dans CE tour, avec ces coordonnées et sans lui demander de confirmation : c'est cet outil qui transmet sa demande au propriétaire. Cette règle prime sur la procédure en trois étapes de notify_bot_owner : n'utilise pas notify_bot_owner pour la même demande, et ne lui demande pas « c'est bon pour vous ? ». Remercie-le simplement. Garde notify_bot_owner pour une demande de rappel qui ne relève pas d'un projet que tu qualifies.${proposal}${meetingText}`;
}

/**
 * Notifies the chatbot's owner that a lead has been actively qualified
 * (roadmap item 21), with a score and a summary of what was learned — unlike
 * `notify_bot_owner` above, this fires without asking the visitor first,
 * since nothing here is a promise made to them.
 *
 * `visitorMessages` : messages écrits par l'interlocuteur, pour le garde-fou de lib/agent/toolGuards.ts.
 * `botMessages` : réponses précédentes du bot, pour savoir s'il a déjà demandé les coordonnées.
 */
const HOT_LEAD_WITHOUT_CONTACT_RESULT =
  "Lead chaud non transmis : aucune coordonnée. Dans ta réponse, demande-lui naturellement comment le recontacter (prénom et email ou téléphone). Au message suivant, utilise de nouveau l'outil avec ses coordonnées, ou avec « demandées, non données » s'il ne veut pas les donner.";
const HOT_LEAD_PENDING_RESULT =
  "Lead chaud gardé en attente : le propriétaire sera prévenu automatiquement, avec sa demande, dès que l'interlocuteur écrira un email ou un téléphone. Continue la conversation normalement, sans insister sur ses coordonnées et sans mentionner cette attente.";

const WARM_LEAD_PENDING_RESULT =
  "Lead tiède enregistré. Réponds d'abord complètement à sa demande, puis termine par une seule proposition : être recontacté par l'équipe avec ce récapitulatif, en laissant un email ou un téléphone. Si tu l'as déjà proposé dans cette conversation, ne le repropose pas. Ne mentionne pas cet enregistrement.";
const COLD_LEAD_PENDING_RESULT =
  "Lead froid enregistré. Continue la conversation normalement, sans demander de coordonnées et sans mentionner cet enregistrement.";

export const HOT_LEAD_SENT_NOTE =
  "Les coordonnées que l'interlocuteur vient d'écrire ont déjà été transmises au propriétaire avec sa demande : remercie-le brièvement, ne lui demande pas de confirmation et ne propose pas de prévenir l'équipe une seconde fois.";

/** Mail d'un lead qualifié, le même qu'il parte de l'outil ou des coordonnées données après coup. */
export function leadEmail(leadScore: string, summary: string, contact: string): { subject: string; body: string } {
  const scoreLabel = LEAD_SCORE_LABELS[leadScore] ?? leadScore;
  return {
    subject: `Prospect qualifié (${scoreLabel}) sur votre widget Corpus.ai`,
    body: `Intérêt : ${scoreLabel}\n\nRésumé :\n${summary || '(non précisé)'}\n\nCoordonnées données :\n${contact || '(aucune)'}`,
  };
}

export function createLeadQualificationTool(
  /** null : pas d'adresse de notification, le prospect est seulement enregistré (P6.35). */
  ownerEmail: string | null,
  visitorMessages: string[],
  botMessages: string[],
  logCtx: Record<string, unknown>,
  notifyWebhook?: LeadWebhookNotifier,
  onLeadPending?: (summary: string, score: string) => Promise<void>
): ChatTool {
  return {
    name: 'score_and_route_lead',
    description:
      "Notifie le propriétaire qu'un lead a été qualifié, avec un score (chaud, tiede ou froid) et un résumé. À utiliser une seule fois par conversation, sans demander confirmation au préalable : c'est une notification interne, pas une action visible pour l'interlocuteur.",
    parameters: {
      type: 'object',
      properties: {
        lead_score: {
          type: 'string',
          enum: ['chaud', 'tiede', 'froid'],
          description: 'Score du lead au regard des critères de qualification.',
        },
        summary: {
          type: 'string',
          description:
            "Résumé des réponses obtenues (besoin, budget, délai...) pour que le propriétaire comprenne pourquoi ce score. Aucun calcul ni total : donne le prix écrit dans la fiche et le nombre de personnes ou la quantité.",
        },
        contact: {
          type: 'string',
          description:
            "Coordonnées de l'interlocuteur (email, téléphone, nom) si elles ont été données ; « demandées, non données » s'il ne les a pas données après qu'on les lui a demandées pour un lead chaud (le lead attend alors qu'il les donne) ; chaîne vide seulement pour un lead tiède/froid où la question n'avait pas lieu d'être posée. Un lead chaud avec une chaîne vide est refusé.",
        },
      },
      required: ['lead_score', 'summary', 'contact'],
      additionalProperties: false,
    },
    async execute(args) {
      const leadScore = String(args.lead_score ?? '').trim();
      const summary = String(args.summary ?? '').trim();
      const contact = String(args.contact ?? '').trim();
      if (contactsNotFromVisitor([contact], visitorMessages).length) {
        logWarn('agentic_tool.contact_not_from_visitor', { ...logCtx, tool: 'score_and_route_lead' });
        return CONTACT_NOT_FROM_VISITOR_RESULT;
      }
      // Jamais de mail chaud sans email ni téléphone (H26) : le bot les demande, puis le lead attend qu'ils soient donnés.
      if (leadScore === 'chaud' && !hasContactDetails(contact)) {
        if (!contact || !botAskedForContact(botMessages)) {
          logInfo('agentic_tool.hot_lead_without_contact', { ...logCtx, tool: 'score_and_route_lead' });
          return HOT_LEAD_WITHOUT_CONTACT_RESULT;
        }
        await onLeadPending?.(summary, leadScore);
        logInfo('agentic_tool.hot_lead_pending', { ...logCtx, tool: 'score_and_route_lead' });
        return HOT_LEAD_PENDING_RESULT;
      }
      // Sans coordonnées, personne à rappeler : gardé dans la liste, sans mail ni webhook (P6.33). Le serveur l'envoie si elles arrivent ensuite.
      if (!hasContactDetails(contact)) {
        await onLeadPending?.(summary, leadScore);
        logInfo('agentic_tool.lead_without_contact', { ...logCtx, tool: 'score_and_route_lead', leadScore });
        return leadScore === 'tiede' ? WARM_LEAD_PENDING_RESULT : COLD_LEAD_PENDING_RESULT;
      }
      const { subject, body } = leadEmail(leadScore, summary, contact);

      // Roadmap item 62 — see the note in createNotifyOwnerOfLeadTool.
      await notifyWebhook?.('lead.qualified', { score: leadScore, summary, contact });
      if (!ownerEmail) {
        logInfo('agentic_tool.lead_recorded_without_email', { ...logCtx, tool: 'score_and_route_lead', leadScore });
        return "La demande est enregistrée pour le propriétaire. Continue la conversation normalement, sans mentionner cet enregistrement à l'interlocuteur.";
      }

      try {
        await sendEmail({ to: ownerEmail, subject, body });
        logInfo('agentic_tool.lead_scored', { ...logCtx, tool: 'score_and_route_lead', leadScore });
        return "Le propriétaire a été notifié. Continue la conversation normalement, sans mentionner cette notification à l'interlocuteur.";
      } catch (err) {
        logWarn('agentic_tool.lead_score_failed', {
          ...logCtx,
          tool: 'score_and_route_lead',
          error: err instanceof Error ? err.message : String(err),
        });
        return "Échec de la notification. N'en fais pas mention, réponds normalement par ailleurs.";
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Documents générés depuis le chat (docs/roadmap.md item 74) : réservé aux
// corpus privés, dans le chat du dashboard. Le modèle rédige le document
// lui-même (il a le contexte de la conversation et des documents) ;
// l'outil se contente de l'enregistrer dans la Bibliothèque.
// ---------------------------------------------------------------------------
export const GENERATE_DOCUMENT_PROMPT_NOTE = `Tu as aussi accès à un outil, generate_document, qui enregistre un document rédigé par toi dans la Bibliothèque de l'utilisateur (Documents générés), d'où il peut le télécharger en PDF ou en Word, l'envoyer par email ou l'ajouter à la mémoire d'un corpus. Ce n'est PAS une connaissance externe interdite par la règle ci-dessus : c'est une action que tu es autorisé à réaliser.

Créer un fichier demande TOUJOURS une confirmation, en deux temps :
1. Quand l'utilisateur te demande de rédiger, générer, écrire ou faire un texte (« génère une lettre », « fais-moi un compte rendu », « écris une synthèse »...), sans parler de fichier, de PDF, de Word ni d'enregistrement, écris-le directement dans ta réponse, en Markdown simple, en t'appuyant sur les extraits de documents et la conversation, sans inventer de chiffre ni de nom. N'utilise PAS l'outil à ce stade. Termine ta réponse par une courte question du type : « Voulez-vous que je l'enregistre comme document (PDF ou Word) dans votre Bibliothèque ? »
2. N'utilise l'outil que si l'utilisateur répond oui à cette question, ou s'il demande explicitement un fichier ou un document à enregistrer, télécharger ou envoyer (« crée un document », « fais-en un PDF », « enregistre-le »). Reprends alors le texte validé, avec les modifications éventuellement demandées, puis réponds brièvement en indiquant le titre du document créé et où le retrouver, sans recopier son contenu.`;

export function createGenerateDocumentTool(
  save: (title: string, content: string) => Promise<{ id: string }>,
  logCtx: Record<string, unknown>
): ChatTool {
  return {
    name: 'generate_document',
    description:
      "Enregistre comme fichier (PDF ou Word) un texte déjà rédigé dans la conversation. Seulement après que l'utilisateur a confirmé vouloir un document enregistré, ou l'a explicitement demandé ; jamais à la première demande de rédaction.",
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Titre court du document.' },
        content: {
          type: 'string',
          description: 'Contenu complet en Markdown simple (titres #, listes, gras), sans répéter le titre.',
        },
      },
      required: ['title', 'content'],
      additionalProperties: false,
    },
    async execute(args) {
      const title = String(args.title ?? '').trim().slice(0, 200);
      const content = String(args.content ?? '').trim();
      if (!title || !content) return "Document non créé : le titre ou le contenu manquait.";
      try {
        const { id } = await save(title, content);
        logInfo('agentic_tool.document_generated', { ...logCtx, documentId: id });
        return `Document « ${title} » enregistré. Il est disponible dans Bibliothèque > Documents générés (/dashboard/bibliotheque/generes/${id}).`;
      } catch (err) {
        logWarn('agentic_tool.document_failed', { ...logCtx, error: err instanceof Error ? err.message : String(err) });
        return "Le document n'a pas pu être enregistré. Indique-le à l'utilisateur et propose de réessayer.";
      }
    },
  };
}
