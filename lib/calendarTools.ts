import type { SupabaseClient } from '@supabase/supabase-js';
import type { CalendarProvider, Database } from '@/types/database';
import type { ChatTool } from '@/lib/openai';
import { getBusyIntervals } from '@/lib/calendars';
import {
  checkSlot,
  dayRange,
  formatParisDateTime,
  formatParisTime,
  freeSlotsForDay,
  parseParisDateTime,
  todayInParis,
} from '@/lib/calendarSlots';
import { isValidDueDate } from '@/lib/taskDates';
import { sendEmail } from '@/lib/email';
import { logInfo, logWarn } from '@/lib/logger';

// Rendez-vous depuis le chatbot de site (docs/roadmap.md item 80, règles du
// 2026-11-12) : le chatbot vérifie si le créneau demandé par le visiteur est
// libre et transmet une demande au propriétaire. Il ne réserve jamais lui-même.
// Il ne propose des créneaux que si l'option est activée (palier PME).

export interface CalendarToolContext {
  admin: SupabaseClient<Database>;
  organizationId: string;
  chatbotId: string;
  chatbotName: string;
  provider: CalendarProvider;
  durationMinutes: number;
  ownerEmail: string | null;
  suggestSlots: boolean;
  logCtx: Record<string, unknown>;
}

export function buildCalendarPromptNote(ctx: Pick<CalendarToolContext, 'durationMinutes' | 'suggestSlots'>, now: Date): string {
  const today = now.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `Tu peux aussi aider le visiteur à demander un rendez-vous (${ctx.durationMinutes} minutes, en semaine de 9h à 18h, heure de Paris). Nous sommes le ${today}. Ce n'est PAS une connaissance externe interdite : ce sont des actions que tu es autorisé à réaliser.

- check_availability vérifie si un créneau précis est libre. Convertis toi-même la demande du visiteur (« jeudi à 14h ») en date au format AAAA-MM-JJTHH:MM.
${ctx.suggestSlots ? '- list_free_slots donne les créneaux libres d\'une journée : tu peux en proposer quelques-uns au visiteur.\n' : '- Tu ne proposes jamais de créneau toi-même : demande au visiteur le jour et l\'heure qui lui conviennent, puis vérifie-les.\n'}- request_meeting transmet la demande au propriétaire. Avant de l'utiliser : vérifie que le créneau est libre, obtiens le nom et un moyen de contact du visiteur (email ou téléphone), puis fais-lui confirmer. Précise toujours que c'est une DEMANDE : le rendez-vous n'est confirmé qu'après la réponse du propriétaire. N'affirme jamais qu'il est réservé.`;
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
        "Transmet au propriétaire une demande de rendez-vous pour un créneau libre. Seulement après avoir vérifié le créneau, obtenu les coordonnées du visiteur et sa confirmation.",
      parameters: {
        type: 'object',
        properties: {
          start: { type: 'string', description: 'Début du créneau, format AAAA-MM-JJTHH:MM, heure de Paris.' },
          visitor_contact: { type: 'string', description: 'Nom et coordonnées du visiteur (email ou téléphone).' },
          summary: { type: 'string', description: 'Objet du rendez-vous, en une ou deux phrases.' },
        },
        required: ['start', 'visitor_contact', 'summary'],
        additionalProperties: false,
      },
      async execute(args) {
        const start = parseParisDateTime(String(args.start ?? ''));
        const contact = String(args.visitor_contact ?? '').trim().slice(0, 300);
        const summary = String(args.summary ?? '').trim().slice(0, 1000);
        if (!start) return 'Date illisible : utilise le format AAAA-MM-JJTHH:MM.';
        if (!contact) return "Demande non transmise : il manque les coordonnées du visiteur.";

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

        // Une tâche datée pour le propriétaire : la demande apparaît dans sa liste, avec rappel.
        const { error: taskError } = await ctx.admin.from('tasks').insert({
          organization_id: ctx.organizationId,
          chatbot_id: ctx.chatbotId,
          title: `Rendez-vous demandé : ${contact}`.slice(0, 200),
          description: `Créneau demandé le ${when} (${ctx.durationMinutes} min) via ${ctx.chatbotName}. ${summary}`.slice(0, 2000),
          due_date: paris,
          due_time: formatParisTime(start),
          priority: 'high',
          remind_before_minutes: 60,
        });
        if (taskError) logWarn('calendar_tool.task_failed', { ...ctx.logCtx, error: taskError.message });

        if (ctx.ownerEmail) {
          try {
            await sendEmail({
              to: ctx.ownerEmail,
              subject: `Demande de rendez-vous le ${when}`,
              body: `Un visiteur de ${ctx.chatbotName} demande un rendez-vous.\n\nCréneau : ${when} (${ctx.durationMinutes} minutes)\nVisiteur : ${contact}\nObjet : ${summary}\n\nLe créneau était libre dans votre agenda au moment de la demande. Rien n'a été réservé : recontactez le visiteur pour confirmer. La demande figure aussi dans vos actions.`,
            });
          } catch (err) {
            logWarn('calendar_tool.email_failed', { ...ctx.logCtx, error: err instanceof Error ? err.message : String(err) });
          }
        }
        logInfo('calendar_tool.meeting_requested', ctx.logCtx);
        return `Demande transmise pour le ${when}. Le propriétaire recontactera le visiteur pour confirmer.`;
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
