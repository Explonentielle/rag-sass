import {
  OVERDUE_DIGEST_HOUR,
  formatDue,
  hourInParis,
  reminderInstant,
  todayInParis,
} from '@/lib/tasks/taskDates';

// Règles pures des rappels de tâches (lib/tasks/taskReminders.ts fait les accès
// base et email). Le cron peut tourner aussi souvent qu'on veut : une tâche
// n'est rappelée qu'une fois (reminder_sent_at) et ne figure qu'une fois par
// jour dans le résumé des retards (overdue_notified_on).

export interface ReminderTask {
  id: string;
  organizationId: string;
  createdBy: string | null;
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  remindBeforeMinutes: number | null;
  reminderSentAt: string | null;
  overdueNotifiedOn: string | null;
  chatbotName: string | null;
  /** Adresse de rappel réglée sur le corpus d'origine de la tâche, s'il y en a une. */
  reminderEmail: string | null;
}

/** Tâches dont le moment du rappel est arrivé et qui n'ont pas encore été rappelées. */
export function selectDueReminders(tasks: ReminderTask[], now: Date): ReminderTask[] {
  return tasks.filter((t) => {
    if (t.reminderSentAt || t.remindBeforeMinutes === null) return false;
    const remindAt = reminderInstant(t.dueDate, t.dueTime, t.remindBeforeMinutes);
    return remindAt !== null && remindAt.getTime() <= now.getTime();
  });
}

/**
 * Tâches échues un jour précédent, pas encore signalées aujourd'hui. Vide
 * avant OVERDUE_DIGEST_HOUR (heure de Paris) pour ne pas écrire en pleine nuit.
 */
export function selectOverdueDigest(tasks: ReminderTask[], now: Date, excludeIds: Set<string>): ReminderTask[] {
  if (hourInParis(now) < OVERDUE_DIGEST_HOUR) return [];
  const today = todayInParis(now);
  return tasks.filter(
    (t) =>
      !excludeIds.has(t.id) &&
      t.remindBeforeMinutes !== null &&
      t.dueDate !== null &&
      t.dueDate < today &&
      t.overdueNotifiedOn !== today
  );
}

/**
 * Destinataire : l'adresse de rappel du corpus d'origine si elle est réglée,
 * sinon le créateur de la tâche, à défaut les owners/admins de son organisation.
 */
export function recipientKey(task: ReminderTask): string {
  if (task.reminderEmail) return `email:${task.reminderEmail.toLowerCase()}`;
  return task.createdBy ? `user:${task.createdBy}` : `org:${task.organizationId}`;
}

export function groupByRecipient(tasks: ReminderTask[]): Map<string, ReminderTask[]> {
  const groups = new Map<string, ReminderTask[]>();
  for (const task of tasks) {
    const key = recipientKey(task);
    groups.set(key, [...(groups.get(key) ?? []), task]);
  }
  return groups;
}

function taskLine(task: ReminderTask, now: Date): string {
  const due = task.dueDate ? ` (${formatDue(task.dueDate, task.dueTime, now)})` : '';
  const source = task.chatbotName ? ` · ${task.chatbotName}` : '';
  return `- ${task.title}${due}${source}`;
}

/** Un seul email par destinataire : les rappels du moment, puis les retards. */
export function buildReminderEmail(
  dueSoon: ReminderTask[],
  overdue: ReminderTask[],
  now: Date
): { subject: string; body: string } {
  let subject: string;
  if (dueSoon.length === 1 && overdue.length === 0) subject = `Rappel : ${dueSoon[0].title}`;
  else if (dueSoon.length > 0) subject = `Rappel : ${dueSoon.length + overdue.length} actions à traiter`;
  else subject = overdue.length === 1 ? '1 action en retard' : `${overdue.length} actions en retard`;

  const sections: string[] = [];
  if (dueSoon.length > 0) {
    sections.push(`À faire :\n${dueSoon.map((t) => taskLine(t, now)).join('\n')}`);
  }
  if (overdue.length > 0) {
    sections.push(`En retard :\n${overdue.map((t) => taskLine(t, now)).join('\n')}`);
  }

  const body = [
    'Bonjour,',
    sections.join('\n\n'),
    'Retrouvez et cochez vos actions dans votre espace, sur l’accueil, « Vos actions ». Vous pouvez y changer ou couper le rappel de chacune.',
  ].join('\n\n');

  return { subject: subject.length > 120 ? `${subject.slice(0, 117)}...` : subject, body };
}
