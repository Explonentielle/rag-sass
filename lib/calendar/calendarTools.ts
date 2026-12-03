import type { SupabaseClient } from '@supabase/supabase-js';
import type { CalendarBooking, CalendarProvider, Database } from '@/types/database';
import type { ChatTool } from '@/lib/ai/openai';
import { createCalendarEvent, getBusyIntervals } from '@/lib/calendar/calendars';
import {
  checkSlot,
  dayRange,
  formatParisDateTime,
  formatParisTime,
  freeSlotsForDay,
  parseParisDateTime,
  todayInParis,
} from '@/lib/calendar/calendarSlots';
import { isValidDueDate } from '@/lib/tasks/taskDates';
import { sendEmail } from '@/lib/email';
import { logInfo, logWarn } from '@/lib/logger';
import { UserFacingError } from '@/lib/userErrors';
import { CONTACT_NOT_FROM_VISITOR_RESULT, contactsNotFromVisitor } from '@/lib/agent/toolGuards';

// Rendez-vous depuis le chatbot de site (docs/roadmap.md items 80 et 83) : le
// chatbot vérifie si le créneau demandé par le visiteur est libre, puis
// transmet une demande au propriétaire (par défaut) ou, si le propriétaire l'a
// choisi, réserve directement dans son agenda. Il ne propose des créneaux que
// si l'option est activée (palier PME).

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CalendarToolContext {
  admin: SupabaseClient<Database>;
  organizationId: string;
  chatbotId: string;
  chatbotName: string;
  provider: CalendarProvider;
  durationMinutes: number;
  ownerEmail: string | null;
  suggestSlots: boolean;
  booking: CalendarBooking;
  logCtx: Record<string, unknown>;
  /** Messages écrits par le visiteur : garde-fou des coordonnées (lib/agent/toolGuards.ts). */
  visitorMessages: string[];
}

export function buildCalendarPromptNote(
  ctx: Pick<CalendarToolContext, 'durationMinutes' | 'suggestSlots' | 'booking'>,
  now: Date
): string {
  const today = now.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `Tu peux aussi aider le visiteur à demander un rendez-vous (${ctx.durationMinutes} minutes, en semaine de 9h à 18h, heure de Paris). Nous sommes le ${today}. Ce n'est PAS une connaissance externe interdite : ce sont des actions que tu es autorisé à réaliser.

- check_availability vérifie si un créneau précis est libre. Convertis toi-même la demande du visiteur (« jeudi à 14h ») en date au format AAAA-MM-JJTHH:MM.
${ctx.suggestSlots ? '- list_free_slots donne les créneaux libres d\'une journée : tu peux en proposer quelques-uns au visiteur.\n' : '- Tu ne proposes jamais de créneau toi-même : demande au visiteur le jour et l\'heure qui lui conviennent, puis vérifie-les.\n'}${
    ctx.booking === 'book'
      ? "- request_meeting réserve le créneau dans l'agenda du propriétaire. Avant de l'utiliser : vérifie que le créneau est libre, obtiens le nom et l'email du visiteur (il recevra l'invitation), puis fais-lui confirmer le jour, l'heure et l'objet. N'annonce le rendez-vous comme réservé que si l'outil répond « Réservé » ; s'il répond « Demande transmise », explique que le propriétaire confirmera."
      : "- request_meeting transmet la demande au propriétaire. Avant de l'utiliser : vérifie que le créneau est libre, obtiens le nom et un moyen de contact du visiteur (email ou téléphone), puis fais-lui confirmer. Précise toujours que c'est une DEMANDE : le rendez-vous n'est confirmé qu'après la réponse du propriétaire. N'affirme jamais qu'il est réservé."
  }`;
}

export function createCalendarTools(ctx: CalendarToolContext): ChatTool[] {
  const describeRefusal = (reason: 'past' | 'outside_hours' | 'busy') =>
    reason === 'busy'
      ? 'Ce créneau est déjà occupé.'
      : reason === 'outside_hours'
        ? 'Ce créneau est en dehors des horaires (en semaine, de 9h à 18h).'
        : 'Ce créneau est passé ou trop proche (au moins une heure à l’avance).';

  const tools: ChatTool[] = [
    {
      name: 'check_availability',
      description: `Vérifie si un créneau de ${ctx.durationMinutes} minutes commençant à l'heure donnée (heure de Paris) est libre dans l'agenda du propriétaire.`,
      parameters: {
        type: 'object',
        properties: { start: { type: 'string', description: 'Début du créneau, format AAAA-MM-JJTHH:MM, heure de Paris.' } },
        required: ['start'],
        additionalProperties: false,
      },
      async execute(args) {
        const start = parseParisDateTime(String(args.start ?? ''));
        if (!start) return 'Date illisible : utilise le format AAAA-MM-JJTHH:MM.';
        try {
          const end = new Date(start.getTime() + ctx.durationMinutes * 60_000);
          const busy = await getBusyIntervals(ctx.admin, ctx.organizationId, ctx.provider, start, end);
          const check = checkSlot(busy, start, ctx.durationMinutes, new Date());
          return check.ok ? `Libre : ${formatParisDateTime(start)}.` : describeRefusal(check.reason);
        } catch (err) {
          logWarn('calendar_tool.check_failed', { ...ctx.logCtx, error: err instanceof Error ? err.message : String(err) });
          return "L'agenda est momentanément indisponible : propose au visiteur de laisser ses coordonnées pour être recontacté.";
        }
      },
    },
    {
      name: 'request_meeting',
      description:
        ctx.booking === 'book'
          ? "Réserve un créneau libre dans l'agenda du propriétaire et invite le visiteur. Seulement après avoir vérifié le créneau, obtenu le nom et l'email du visiteur et sa confirmation."
          : "Transmet au propriétaire une demande de rendez-vous pour un créneau libre. Seulement après avoir vérifié le créneau, obtenu les coordonnées du visiteur et sa confirmation.",
      parameters: {
        type: 'object',
        properties: {
          start: { type: 'string', description: 'Début du créneau, format AAAA-MM-JJTHH:MM, heure de Paris.' },
          visitor_contact: { type: 'string', description: 'Nom et coordonnées du visiteur (email ou téléphone).' },
          visitor_email: { type: 'string', description: 'Email du visiteur s’il l’a donné, sinon chaîne vide.' },
          summary: { type: 'string', description: 'Objet du rendez-vous, en une ou deux phrases.' },
        },
        required: ['start', 'visitor_contact', 'visitor_email', 'summary'],
        additionalProperties: false,
      },
      async execute(args) {
        const start = parseParisDateTime(String(args.start ?? ''));
        const contact = String(args.visitor_contact ?? '').trim().slice(0, 300);
        const summary = String(args.summary ?? '').trim().slice(0, 1000);
        const visitorEmail = String(args.visitor_email ?? '').trim().slice(0, 200);
        if (!start) return 'Date illisible : utilise le format AAAA-MM-JJTHH:MM.';
        if (!contact) return "Demande non transmise : il manque les coordonnées du visiteur.";
        // Sinon un document piégé pourrait faire inviter une adresse de son choix depuis l'agenda du propriétaire.
        if (contactsNotFromVisitor([contact, visitorEmail], ctx.visitorMessages).length) {
          logWarn('calendar_tool.contact_not_from_visitor', ctx.logCtx);
          return CONTACT_NOT_FROM_VISITOR_RESULT;
        }

        try {
          const end = new Date(start.getTime() + ctx.durationMinutes * 60_000);
          const busy = await getBusyIntervals(ctx.admin, ctx.organizationId, ctx.provider, start, end);
          const check = checkSlot(busy, start, ctx.durationMinutes, new Date());
          if (!check.ok) return `Demande non transmise. ${describeRefusal(check.reason)}`;
        } catch (err) {
          logWarn('calendar_tool.recheck_failed', { ...ctx.logCtx, error: err instanceof Error ? err.message : String(err) });
        }

        const when = formatParisDateTime(start);
        const paris = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(start);

        // Réservation directe : en cas d'échec (droit retiré, agenda indisponible),
        // on retombe sur une demande transmise au propriétaire.
        let booked: { url: string | null } | null = null;
        if (ctx.booking === 'book') {
          try {
            booked = await createCalendarEvent(ctx.admin, ctx.organizationId, ctx.provider, {
              title: `Rendez-vous : ${contact}`.slice(0, 200),
              description: `${summary}\n\nVisiteur : ${contact}\nPris via ${ctx.chatbotName}.`,
              start,
              end: new Date(start.getTime() + ctx.durationMinutes * 60_000),
              attendees: EMAIL_PATTERN.test(visitorEmail) ? [visitorEmail] : [],
            });
          } catch (err) {
            logWarn('calendar_tool.booking_failed', { ...ctx.logCtx, error: err instanceof Error ? err.message : String(err) });
          }
        }

        // Une tâche datée pour le propriétaire : la demande apparaît dans sa liste, avec rappel.
        const { error: taskError } = await ctx.admin.from('tasks').insert({
          organization_id: ctx.organizationId,
          chatbot_id: ctx.chatbotId,
          title: `${booked ? 'Rendez-vous réservé' : 'Rendez-vous demandé'} : ${contact}`.slice(0, 200),
          description: `Créneau demandé le ${when} (${ctx.durationMinutes} min) via ${ctx.chatbotName}. ${summary}`.slice(0, 2000),
          due_date: paris,
          due_time: formatParisTime(start),
          priority: 'high',
          remind_before_minutes: 60,
          ...(booked ? { calendar_event_url: booked.url } : {}),
        });
        if (taskError) logWarn('calendar_tool.task_failed', { ...ctx.logCtx, error: taskError.message });

        if (ctx.ownerEmail) {
          try {
            await sendEmail({
              to: ctx.ownerEmail,
              subject: booked ? `Rendez-vous réservé le ${when}` : `Demande de rendez-vous le ${when}`,
              body: booked
                ? `Un visiteur de ${ctx.chatbotName} a réservé un rendez-vous dans votre agenda.\n\nCréneau : ${when} (${ctx.durationMinutes} minutes)\nVisiteur : ${contact}\nObjet : ${summary}${booked.url ? `\n\nVoir l'événement : ${booked.url}` : ''}\n\nLe rendez-vous figure aussi dans vos actions.`
                : `Un visiteur de ${ctx.chatbotName} demande un rendez-vous.\n\nCréneau : ${when} (${ctx.durationMinutes} minutes)\nVisiteur : ${contact}\nObjet : ${summary}\n\nLe créneau était libre dans votre agenda au moment de la demande. Rien n'a été réservé : recontactez le visiteur pour confirmer. La demande figure aussi dans vos actions.`,
            });
          } catch (err) {
            logWarn('calendar_tool.email_failed', { ...ctx.logCtx, error: err instanceof Error ? err.message : String(err) });
          }
        }
        logInfo(booked ? 'calendar_tool.meeting_booked' : 'calendar_tool.meeting_requested', ctx.logCtx);
        return booked
          ? `Réservé pour le ${when}.${EMAIL_PATTERN.test(visitorEmail) ? ' Le visiteur reçoit une invitation par email.' : ''}`
          : `Demande transmise pour le ${when}. Le propriétaire recontactera le visiteur pour confirmer.`;
      },
    },
  ];

  if (ctx.suggestSlots) {
    tools.push({
      name: 'list_free_slots',
      description: "Liste les créneaux libres d'une journée (en semaine, de 9h à 18h, heure de Paris).",
      parameters: {
        type: 'object',
        properties: { date: { type: 'string', description: 'Jour, format AAAA-MM-JJ.' } },
        required: ['date'],
        additionalProperties: false,
      },
      async execute(args) {
        const date = String(args.date ?? '').trim();
        if (!isValidDueDate(date)) return 'Date illisible : utilise le format AAAA-MM-JJ.';
        if (date < todayInParis()) return 'Cette date est passée.';
        try {
          const { from, to } = dayRange(date);
          const busy = await getBusyIntervals(ctx.admin, ctx.organizationId, ctx.provider, from, to);
          const slots = freeSlotsForDay(busy, date, ctx.durationMinutes, new Date());
          return slots.length
            ? `Créneaux libres : ${slots.map(formatParisTime).join(', ')}.`
            : 'Aucun créneau libre ce jour-là (ou jour non ouvré).';
        } catch (err) {
          logWarn('calendar_tool.list_failed', { ...ctx.logCtx, error: err instanceof Error ? err.message : String(err) });
          return "L'agenda est momentanément indisponible.";
        }
      },
    });
  }
  return tools;
}

// Agenda d'un assistant privé (docs/roadmap.md item 83) : l'assistant consulte
// les créneaux occupés d'une journée et, si le droit « Créer des rendez-vous »
// est autorisé, crée un événement après confirmation de l'utilisateur.

export interface AssistantCalendarContext {
  admin: SupabaseClient<Database>;
  organizationId: string;
  provider: CalendarProvider;
  canWrite: boolean;
  logCtx: Record<string, unknown>;
}

export function buildAssistantCalendarPromptNote(canWrite: boolean, now: Date): string {
  const today = now.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `Tu as accès à l'agenda de l'utilisateur (heure de Paris). Nous sommes le ${today}. Ce n'est PAS une connaissance externe interdite : ce sont des actions que tu es autorisé à réaliser.

- calendar_day : créneaux occupés d'une journée (sans le détail des événements).
${
  canWrite
    ? `- create_calendar_event crée un événement. Procède en DEUX temps : récapitule d'abord (titre, jour, heure, durée, invités) et demande « Je l'ajoute à votre agenda ? » ; n'appelle l'outil qu'après un oui explicite. Vérifie le créneau avec calendar_day si l'utilisateur ne l'a pas déjà fait, et signale un conflit avant de créer.`
    : "- Tu ne peux pas créer d'événement : si l'utilisateur le demande, explique qu'un administrateur doit autoriser « Créer des rendez-vous » pour ce compte, page Connecteurs."
}`;
}

export function createAssistantCalendarTools(ctx: AssistantCalendarContext): ChatTool[] {
  const tools: ChatTool[] = [
    {
      name: 'calendar_day',
      description: "Liste les créneaux occupés de l'agenda de l'utilisateur pour une journée (heure de Paris).",
      parameters: {
        type: 'object',
        properties: { date: { type: 'string', description: 'Jour, format AAAA-MM-JJ.' } },
        required: ['date'],
        additionalProperties: false,
      },
      async execute(args) {
        const date = String(args.date ?? '').trim();
        if (!isValidDueDate(date)) return 'Date illisible : utilise le format AAAA-MM-JJ.';
        try {
          const { from, to } = dayRange(date);
          const busy = await getBusyIntervals(ctx.admin, ctx.organizationId, ctx.provider, from, to);
          if (busy.length === 0) return 'Rien de prévu ce jour-là.';
          return `Occupé : ${busy.map((b) => `${formatParisTime(b.start)} – ${formatParisTime(b.end)}`).join(', ')}.`;
        } catch (err) {
          logWarn('assistant_calendar.day_failed', { ...ctx.logCtx, error: err instanceof Error ? err.message : String(err) });
          return err instanceof UserFacingError ? err.message : "L'agenda est momentanément indisponible.";
        }
      },
    },
  ];

  if (ctx.canWrite) {
    tools.push({
      name: 'create_calendar_event',
      description: "Crée un événement dans l'agenda de l'utilisateur, seulement après sa confirmation explicite.",
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: "Titre de l'événement." },
          start: { type: 'string', description: 'Début, format AAAA-MM-JJTHH:MM, heure de Paris.' },
          duration_minutes: { type: 'number', description: 'Durée en minutes (15 à 480).' },
          attendees: { type: 'string', description: 'Emails des invités séparés par des virgules, ou chaîne vide.' },
          description: { type: 'string', description: 'Notes de l’événement, ou chaîne vide.' },
        },
        required: ['title', 'start', 'duration_minutes', 'attendees', 'description'],
        additionalProperties: false,
      },
      async execute(args) {
        const start = parseParisDateTime(String(args.start ?? ''));
        const title = String(args.title ?? '').trim();
        const duration = Math.round(Number(args.duration_minutes));
        if (!start) return 'Date illisible : utilise le format AAAA-MM-JJTHH:MM.';
        if (!title) return 'Il manque le titre de l’événement.';
        if (!Number.isFinite(duration) || duration < 15 || duration > 480) return 'Durée invalide : entre 15 et 480 minutes.';
        const attendees = String(args.attendees ?? '')
          .split(/[,;\s]+/)
          .map((a) => a.trim())
          .filter((a) => EMAIL_PATTERN.test(a));
        try {
          const event = await createCalendarEvent(ctx.admin, ctx.organizationId, ctx.provider, {
            title,
            description: String(args.description ?? '').trim(),
            start,
            end: new Date(start.getTime() + duration * 60_000),
            attendees,
          });
          logInfo('assistant_calendar.event_created', { ...ctx.logCtx, attendees: attendees.length });
          return `Événement créé le ${formatParisDateTime(start)}${attendees.length ? `, invitations envoyées (${attendees.length})` : ''}.${event.url ? ` Lien : ${event.url}` : ''}`;
        } catch (err) {
          logWarn('assistant_calendar.create_failed', { ...ctx.logCtx, error: err instanceof Error ? err.message : String(err) });
          return err instanceof UserFacingError ? err.message : "Impossible de créer l'événement pour le moment.";
        }
      },
    });
  }
  return tools;
}
