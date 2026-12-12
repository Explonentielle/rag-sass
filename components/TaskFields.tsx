'use client';

import { REMINDER_OPTIONS, isTaskOverdue, reminderInstant } from '@/lib/tasks/taskDates';
import { DEFAULT_REMINDER_MINUTES, TASK_DESCRIPTION_MAX, TASK_TITLE_MAX, type TaskInput } from '@/lib/tasks/taskInput';
import type { TaskPriority } from '@/types/database';

// Formulaire d'une tâche, partagé par l'ajout (brouillons proposés après
// saisie ou dictée) et la modification d'une tâche existante.

export interface TaskDraft {
  title: string;
  description: string;
  dueDate: string;
  dueTime: string;
  priority: TaskPriority;
  reminder: string;
}

export function emptyDraft(title = ''): TaskDraft {
  return { title, description: '', dueDate: '', dueTime: '', priority: 'normal', reminder: 'none' };
}

/** Une tâche proposée : rappel « à l'échéance » par défaut dès qu'elle est datée. */
export function draftFromInput(task: TaskInput): TaskDraft {
  const minutes = task.remindBeforeMinutes ?? (task.dueDate ? DEFAULT_REMINDER_MINUTES : null);
  return {
    title: task.title,
    description: task.description ?? '',
    dueDate: task.dueDate ?? '',
    dueTime: task.dueTime ?? '',
    priority: task.priority,
    reminder: minutes === null ? 'none' : String(minutes),
  };
}

/** Corps envoyé à l'API (création ou modification). */
export function draftToPayload(draft: TaskDraft) {
  const hasDate = draft.dueDate !== '';
  return {
    title: draft.title.trim(),
    description: draft.description.trim() || null,
    dueDate: hasDate ? draft.dueDate : null,
    dueTime: hasDate && draft.dueTime ? draft.dueTime : null,
    priority: draft.priority,
    remindBeforeMinutes: hasDate && draft.reminder !== 'none' ? Number(draft.reminder) : null,
  };
}

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50';
// Safari iOS impose une largeur minimale aux champs date et heure, qui débordaient sur la colonne voisine.
const dateFieldClass = `${fieldClass} mt-1 min-h-[2.375rem] min-w-0 max-w-full appearance-none`;

export default function TaskFields({
  value,
  onChange,
  disabled,
  idPrefix,
}: {
  value: TaskDraft;
  onChange: (next: TaskDraft) => void;
  disabled?: boolean;
  idPrefix: string;
}) {
  const set = (patch: Partial<TaskDraft>) => onChange({ ...value, ...patch });
  const hasDate = value.dueDate !== '';
  // Moment du rappel déjà passé (échéance aujourd'hui avec « la veille », ou
  // dans 30 min avec « 1 h avant ») : l'API l'enregistre comme déjà envoyé
  // (on ne rappelle pas après coup, app/api/tasks), donc aucun email ne
  // partira. On le dit avant l'enregistrement plutôt que de bloquer.
  const now = new Date();
  const isPastReminder = (minutes: number) => {
    const at = reminderInstant(hasDate ? value.dueDate : null, value.dueTime || null, minutes);
    return at !== null && at.getTime() <= now.getTime();
  };
  const reminderMinutes = hasDate && value.reminder !== 'none' ? Number(value.reminder) : null;
  const dueIsPast = hasDate && isTaskOverdue(value.dueDate, value.dueTime || null, now);
  const reminderIsPast = !dueIsPast && reminderMinutes !== null && isPastReminder(reminderMinutes);

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${idPrefix}-title`} className="sr-only">
          Intitulé de l’action
        </label>
        <input
          id={`${idPrefix}-title`}
          value={value.title}
          maxLength={TASK_TITLE_MAX}
          disabled={disabled}
          onChange={(e) => set({ title: e.target.value })}
          placeholder="Intitulé de l’action"
          className={`${fieldClass} font-medium`}
        />
      </div>

      <div>
        <label htmlFor={`${idPrefix}-description`} className="sr-only">
          Détails
        </label>
        <textarea
          id={`${idPrefix}-description`}
          value={value.description}
          maxLength={TASK_DESCRIPTION_MAX}
          disabled={disabled}
          rows={2}
          onChange={(e) => set({ description: e.target.value })}
          placeholder="Détails (facultatif)"
          className={fieldClass}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="min-w-0">
          <label htmlFor={`${idPrefix}-date`} className="text-xs font-medium text-slate-600">
            Échéance
          </label>
          <input
            id={`${idPrefix}-date`}
            type="date"
            value={value.dueDate}
            disabled={disabled}
            onChange={(e) => {
              const dueDate = e.target.value;
              // Une date fraîchement posée reçoit le rappel par défaut ;
              // sans date, plus d'heure ni de rappel.
              if (!dueDate) set({ dueDate, dueTime: '', reminder: 'none' });
              else if (!hasDate) set({ dueDate, reminder: String(DEFAULT_REMINDER_MINUTES) });
              else set({ dueDate });
            }}
            className={dateFieldClass}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${idPrefix}-time`} className="text-xs font-medium text-slate-600">
            Heure
          </label>
          <input
            id={`${idPrefix}-time`}
            type="time"
            value={value.dueTime}
            disabled={disabled || !hasDate}
            onChange={(e) => set({ dueTime: e.target.value })}
            title={hasDate ? undefined : "Choisissez d'abord une date"}
            className={dateFieldClass}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-reminder`} className="text-xs font-medium text-slate-600">
            Rappel par email
          </label>
          <select
            id={`${idPrefix}-reminder`}
            value={hasDate ? value.reminder : 'none'}
            disabled={disabled || !hasDate}
            onChange={(e) => set({ reminder: e.target.value })}
            className={`${fieldClass} mt-1`}
          >
            {REMINDER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
                {hasDate && !dueIsPast && o.minutes !== null && isPastReminder(o.minutes) ? ' (déjà passé)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-priority`} className="text-xs font-medium text-slate-600">
            Priorité
          </label>
          <select
            id={`${idPrefix}-priority`}
            value={value.priority}
            disabled={disabled}
            onChange={(e) => set({ priority: e.target.value === 'high' ? 'high' : 'normal' })}
            className={`${fieldClass} mt-1`}
          >
            <option value="normal">Normale</option>
            <option value="high">Haute</option>
          </select>
        </div>
      </div>
      {dueIsPast ? (
        <p className="text-xs text-brass-700">
          Cette échéance est déjà passée&nbsp;: pas de rappel
          {reminderMinutes !== null ? ', l’action figurera dans le résumé des retards envoyé chaque matin' : ''}.
        </p>
      ) : reminderIsPast ? (
        <p className="text-xs text-brass-700">
          Le moment de ce rappel est déjà passé&nbsp;: aucun email ne partira. Choisissez «&nbsp;À l’échéance&nbsp;» ou un
          délai plus court.
        </p>
      ) : (
        hasDate &&
        !value.dueTime &&
        value.reminder !== 'none' && <p className="text-xs text-slate-500">Sans heure, le rappel est envoyé à 9h.</p>
      )}
    </div>
  );
}
