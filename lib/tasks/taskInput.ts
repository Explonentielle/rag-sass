import {
  isAllowedReminderMinutes,
  isValidDueDate,
  isValidDueTime,
} from '@/lib/tasks/taskDates';
import type { TaskPriority } from '@/types/database';

// Saisie d'une tâche (écrite, dictée ou proposée par le modèle) : une seule
// forme validée, utilisée par l'API de création, l'API de modification et
// l'analyse de texte libre. Sûr côté navigateur.

export type { TaskPriority };

export interface TaskInput {
  title: string;
  description: string | null;
  /** YYYY-MM-DD, heure de Paris. */
  dueDate: string | null;
  /** HH:MM, toujours null sans date. */
  dueTime: string | null;
  priority: TaskPriority;
  /** Minutes avant l'échéance, null = pas de rappel. */
  remindBeforeMinutes: number | null;
  chatbotId: string | null;
}

export const TASK_TITLE_MAX = 200;
export const TASK_DESCRIPTION_MAX = 2000;
export const TASK_BATCH_MAX = 20;
export const TASK_TEXT_MAX = 4000;

/** Rappel proposé par défaut quand une tâche a une échéance. */
export const DEFAULT_REMINDER_MINUTES = 0;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanString(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/**
 * Valide une tâche venant d'une source non fiable. Renvoie null si le titre
 * manque ; une date, une heure ou un rappel invalides sont simplement
 * ignorés plutôt que de refuser toute la tâche.
 */
export function normalizeTaskInput(raw: unknown): TaskInput | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;

  const title = cleanString(r.title, TASK_TITLE_MAX);
  if (!title) return null;

  const dueDate = typeof r.dueDate === 'string' && isValidDueDate(r.dueDate) ? r.dueDate : null;
  // Une heure n'a de sens qu'avec une date.
  const dueTime = dueDate && typeof r.dueTime === 'string' && isValidDueTime(r.dueTime) ? r.dueTime : null;

  // Un rappel n'a de sens qu'avec une échéance.
  const remindBeforeMinutes =
    dueDate && isAllowedReminderMinutes(r.remindBeforeMinutes) ? r.remindBeforeMinutes : null;

  const chatbotId = typeof r.chatbotId === 'string' && UUID_RE.test(r.chatbotId) ? r.chatbotId : null;

  return {
    title,
    description: cleanString(r.description, TASK_DESCRIPTION_MAX),
    dueDate,
    dueTime,
    priority: r.priority === 'high' ? 'high' : 'normal',
    remindBeforeMinutes,
    chatbotId,
  };
}

/** Valide une liste de tâches ; ignore les entrées invalides et plafonne le nombre. */
export function normalizeTaskInputs(raw: unknown): TaskInput[] {
  if (!Array.isArray(raw)) return [];
  const tasks: TaskInput[] = [];
  for (const item of raw) {
    const task = normalizeTaskInput(item);
    if (task) tasks.push(task);
    if (tasks.length >= TASK_BATCH_MAX) break;
  }
  return tasks;
}

/**
 * Modification partielle d'une tâche : seules les clés présentes sont
 * reprises. Renvoie null si une valeur présente est invalide (message dans
 * `error`).
 */
export interface TaskPatch {
  title?: string;
  description?: string | null;
  dueDate?: string | null;
  dueTime?: string | null;
  priority?: TaskPriority;
  remindBeforeMinutes?: number | null;
  status?: 'pending' | 'done';
}

export function parseTaskPatch(raw: unknown): { patch: TaskPatch } | { error: string } {
  if (typeof raw !== 'object' || raw === null) return { error: 'Corps de requête invalide.' };
  const r = raw as Record<string, unknown>;
  const patch: TaskPatch = {};

  if ('status' in r) {
    if (r.status !== 'pending' && r.status !== 'done') return { error: 'Statut invalide.' };
    patch.status = r.status;
  }
  if ('title' in r) {
    const title = cleanString(r.title, TASK_TITLE_MAX);
    if (!title) return { error: 'Le titre ne peut pas être vide.' };
    patch.title = title;
  }
  if ('description' in r) {
    if (r.description !== null && typeof r.description !== 'string') return { error: 'Description invalide.' };
    patch.description = cleanString(r.description, TASK_DESCRIPTION_MAX);
  }
  if ('dueDate' in r) {
    if (r.dueDate === null || r.dueDate === '') patch.dueDate = null;
    else if (typeof r.dueDate === 'string' && isValidDueDate(r.dueDate)) patch.dueDate = r.dueDate;
    else return { error: 'Date invalide.' };
  }
  if ('dueTime' in r) {
    if (r.dueTime === null || r.dueTime === '') patch.dueTime = null;
    else if (typeof r.dueTime === 'string' && isValidDueTime(r.dueTime)) patch.dueTime = r.dueTime;
    else return { error: 'Heure invalide.' };
  }
  if ('priority' in r) {
    if (r.priority !== 'normal' && r.priority !== 'high') return { error: 'Priorité invalide.' };
    patch.priority = r.priority;
  }
  if ('remindBeforeMinutes' in r) {
    if (r.remindBeforeMinutes === null) patch.remindBeforeMinutes = null;
    else if (isAllowedReminderMinutes(r.remindBeforeMinutes)) patch.remindBeforeMinutes = r.remindBeforeMinutes;
    else return { error: 'Rappel invalide.' };
  }

  if (Object.keys(patch).length === 0) return { error: 'Aucune modification fournie.' };
  // Sans date, ni heure ni rappel n'ont de sens.
  if (patch.dueDate === null) {
    patch.dueTime = null;
    patch.remindBeforeMinutes = null;
  }
  return { patch };
}
