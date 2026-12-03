import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { sendEmail } from '@/lib/email';
import { logInfo, logWarn } from '@/lib/logger';
import { addDays, normalizeTime, todayInParis } from '@/lib/tasks/taskDates';
import {
  buildReminderEmail,
  groupByRecipient,
  selectDueReminders,
  selectOverdueDigest,
  type ReminderTask,
} from '@/lib/tasks/taskReminderRules';

const MAX_TASKS_PER_RUN = 1000;

/**
 * Envoie les rappels de tâches par email. Peut être appelé aussi souvent
 * qu'on veut (toutes les 5 à 15 minutes pour respecter l'heure des rappels) :
 * chaque rappel ne part qu'une fois, et le résumé des retards une fois par
 * jour. Un seul email par destinataire et par passage.
 */
export async function sendTaskReminders(
  admin: SupabaseClient<Database>,
  now: Date = new Date()
): Promise<{ emailsSent: number; tasksReminded: number; tasksInDigest: number }> {
  const today = todayInParis(now);

  // Un rappel part au plus tôt la veille de l'échéance : inutile de lire
  // les tâches plus lointaines.
  const { data: rows, error } = await admin
    .from('tasks')
    .select(
      'id, organization_id, created_by, title, due_date, due_time, remind_before_minutes, reminder_sent_at, overdue_notified_on, chatbots(name, task_reminder_email)'
    )
    .eq('status', 'pending')
    .not('remind_before_minutes', 'is', null)
    .lte('due_date', addDays(today, 2))
    .order('due_date', { ascending: true })
    .limit(MAX_TASKS_PER_RUN);

  if (error) {
    logWarn('task_reminders.query_failed', { error: error.message });
    return { emailsSent: 0, tasksReminded: 0, tasksInDigest: 0 };
  }

  const tasks: ReminderTask[] = (rows ?? []).map((row) => {
    const chatbot = Array.isArray(row.chatbots) ? row.chatbots[0] : row.chatbots;
    return {
      id: row.id,
      organizationId: row.organization_id,
      createdBy: row.created_by,
      title: row.title,
      dueDate: row.due_date,
      dueTime: normalizeTime(row.due_time),
      remindBeforeMinutes: row.remind_before_minutes,
      reminderSentAt: row.reminder_sent_at,
      overdueNotifiedOn: row.overdue_notified_on,
      chatbotName: chatbot?.name ?? null,
      reminderEmail: chatbot?.task_reminder_email ?? null,
    };
  });

  const dueSoon = selectDueReminders(tasks, now);
  const overdue = selectOverdueDigest(tasks, now, new Set(dueSoon.map((t) => t.id)));

  const dueSoonByRecipient = groupByRecipient(dueSoon);
  const overdueByRecipient = groupByRecipient(overdue);
  const recipientKeys = new Set([...dueSoonByRecipient.keys(), ...overdueByRecipient.keys()]);

  const emailCache = new Map<string, string | null>();
  async function emailOf(userId: string): Promise<string | null> {
    if (!emailCache.has(userId)) {
      const { data } = await admin.auth.admin.getUserById(userId);
      emailCache.set(userId, data.user?.email ?? null);
    }
    return emailCache.get(userId) ?? null;
  }

  async function resolveEmails(key: string): Promise<string[]> {
    const separator = key.indexOf(':');
    const kind = key.slice(0, separator);
    const id = key.slice(separator + 1);
    if (kind === 'email') return [id];
    if (kind === 'user') {
      const email = await emailOf(id);
      return email ? [email] : [];
    }
    const { data: admins, error: adminsError } = await admin
      .from('users_organizations')
      .select('user_id')
      .eq('organization_id', id)
      .in('role', ['owner', 'admin']);
    if (adminsError) {
      logWarn('task_reminders.admins_query_failed', { organizationId: id, error: adminsError.message });
      return [];
    }
    const emails = await Promise.all((admins ?? []).map((a) => emailOf(a.user_id)));
    return emails.filter((e): e is string => !!e);
  }

  let emailsSent = 0;
  const remindedIds: string[] = [];
  const notifiedIds: string[] = [];

  for (const key of recipientKeys) {
    const soon = dueSoonByRecipient.get(key) ?? [];
    const late = overdueByRecipient.get(key) ?? [];
    const emails = await resolveEmails(key);
    if (emails.length === 0) {
      logWarn('task_reminders.no_recipient', { recipient: key });
      continue;
    }

    const { subject, body } = buildReminderEmail(soon, late, now);
    let delivered = false;
    for (const to of emails) {
      try {
        await sendEmail({ to, subject, body });
        emailsSent += 1;
        delivered = true;
      } catch (err) {
        logWarn('task_reminders.send_failed', {
          recipient: key,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // Non délivré : on retentera au prochain passage.
    if (delivered) {
      remindedIds.push(...soon.map((t) => t.id));
      notifiedIds.push(...soon.map((t) => t.id), ...late.map((t) => t.id));
    }
  }

  if (remindedIds.length > 0) {
    const { error: markError } = await admin
      .from('tasks')
      .update({ reminder_sent_at: now.toISOString() })
      .in('id', remindedIds);
    if (markError) logWarn('task_reminders.mark_reminded_failed', { error: markError.message });
  }
  if (notifiedIds.length > 0) {
    const { error: markError } = await admin
      .from('tasks')
      .update({ overdue_notified_on: today })
      .in('id', notifiedIds);
    if (markError) logWarn('task_reminders.mark_notified_failed', { error: markError.message });
  }

  const result = { emailsSent, tasksReminded: remindedIds.length, tasksInDigest: overdue.length };
  logInfo('task_reminders.done', result);
  return result;
}
