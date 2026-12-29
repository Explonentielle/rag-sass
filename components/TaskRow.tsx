'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import TaskFields, { draftToPayload, type TaskDraft } from '@/components/TaskFields';
import { BellIcon, CalendarIcon, FlagIcon, PencilIcon, SourceIcon, TrashIcon } from '@/components/taskIcons';
import { describeFailedResponse } from '@/lib/userErrors';
import { formatDue, isTaskOverdue, normalizeTime, reminderLabel, todayInParis } from '@/lib/tasks/taskDates';
import type { TaskPriority, TaskStatus } from '@/types/database';
import { useConfirm } from '@/components/ui/ConfirmDialog';

export interface TaskRowData {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  remindBeforeMinutes: number | null;
  status: TaskStatus;
  /** Corpus d'où vient la tâche (réunion enregistrée), s'il y en a un. */
  sourceName: string | null;
  /** Déjà ajoutée à l'agenda connecté (docs/roadmap.md item 83). */
  inCalendar: boolean;
  calendarEventUrl: string | null;
}

function toDraft(task: TaskRowData): TaskDraft {
  return {
    title: task.title,
    description: task.description ?? '',
    dueDate: task.dueDate ?? '',
    dueTime: normalizeTime(task.dueTime) ?? '',
    priority: task.priority,
    reminder: task.remindBeforeMinutes === null ? 'none' : String(task.remindBeforeMinutes),
  };
}

function Meta({ icon, children, tone = 'muted' }: { icon: React.ReactNode; children: React.ReactNode; tone?: 'muted' | 'danger' | 'accent' | 'warning' }) {
  const tones = {
    muted: 'text-slate-500',
    danger: 'font-medium text-danger-700',
    accent: 'font-medium text-brand-700',
    warning: 'font-medium text-brass-700',
  };
  return (
    <span className={`inline-flex items-center gap-1 ${tones[tone]}`}>
      {icon}
      {children}
    </span>
  );
}

export default function TaskRow({
  task,
  calendarLabel,
  selection,
}: {
  task: TaskRowData;
  calendarLabel: string | null;
  /** Sélection multiple en cours : une case remplace le rond « faite ». */
  selection?: { checked: boolean; onToggle: () => void };
}) {
  const confirm = useConfirm();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<TaskDraft>(() => toDraft(task));
  const [error, setError] = useState<string | null>(null);

  const done = task.status === 'done';
  const overdue = !done && isTaskOverdue(task.dueDate, task.dueTime);
  const dueToday = !done && !overdue && task.dueDate === todayInParis();
  const reminder = !done && task.dueDate ? reminderLabel(task.remindBeforeMinutes) : null;

  async function send(method: 'PATCH' | 'DELETE', body?: unknown): Promise<boolean> {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    const payload = draftToPayload(draft);
    if (!payload.title) {
      setError('Le titre ne peut pas être vide.');
      return;
    }
    if (await send('PATCH', payload)) setEditing(false);
  }

  async function addToCalendar() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/tasks/${task.id}/calendar`, { method: 'POST' });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!(await confirm({ title: `Supprimer l’action « ${task.title} » ?`, confirmLabel: 'Supprimer', tone: 'danger' }))) return;
    await send('DELETE');
  }

  if (editing) {
    return (
      <li className="bg-slate-50/70 px-5 py-4">
        <TaskFields idPrefix={`task-${task.id}`} value={draft} onChange={setDraft} disabled={loading} />
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          {error && <p className="mr-auto text-sm text-danger-600">{error}</p>}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={() => {
              setDraft(toDraft(task));
              setEditing(false);
              setError(null);
            }}
          >
            Annuler
          </Button>
          <Button type="button" size="sm" disabled={loading} onClick={() => void handleSave()}>
            {loading ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className={`group flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/70 ${loading ? 'opacity-60' : ''}`}>
      {selection ? (
        <input
          type="checkbox"
          checked={selection.checked}
          onChange={selection.onToggle}
          aria-label={`Sélectionner « ${task.title} »`}
          className="mt-0.5 h-6 w-6 flex-shrink-0 rounded border-slate-500"
        />
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? `Remettre « ${task.title} » à faire` : `Marquer « ${task.title} » comme faite`}
          disabled={loading}
          onClick={() => void send('PATCH', { status: done ? 'pending' : 'done' })}
          className={`mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
            done
              ? 'border-success-600 bg-success-600 text-white'
              : task.priority === 'high'
                ? 'border-brass-500 hover:bg-brass-50'
                : 'border-slate-500 hover:border-slate-900'
          }`}
        >
          {done && (
            <svg viewBox="0 0 20 20" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3} aria-hidden>
              <path d="M5 10.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>
      )}

      <div className="min-w-0 flex-1">
        <p className={`break-words text-sm font-medium ${done ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
          {task.title}
        </p>
        {task.description && !done && (
          <p className="mt-0.5 line-clamp-2 whitespace-pre-line break-words text-sm text-slate-500">{task.description}</p>
        )}
        {(task.dueDate || reminder || task.sourceName || task.inCalendar || (task.priority === 'high' && !done)) && (
          <p className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1 text-xs">
            {task.dueDate && (
              <Meta icon={<CalendarIcon />} tone={overdue ? 'warning' : dueToday ? 'accent' : 'muted'}>
                {overdue ? 'En retard · ' : ''}
                {formatDue(task.dueDate, task.dueTime)}
              </Meta>
            )}
            {task.priority === 'high' && !done && (
              <Meta icon={<FlagIcon />} tone="warning">
                Priorité haute
              </Meta>
            )}
            {reminder && <Meta icon={<BellIcon />}>{reminder.replace('Rappel : ', '')}</Meta>}
            {task.sourceName && <Meta icon={<SourceIcon />}>{task.sourceName}</Meta>}
            {task.inCalendar &&
              (task.calendarEventUrl ? (
                <a href={task.calendarEventUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  <Meta icon={<CalendarIcon />} tone="accent">
                    Dans l&apos;agenda
                  </Meta>
                </a>
              ) : (
                <Meta icon={<CalendarIcon />} tone="accent">
                  Dans l&apos;agenda
                </Meta>
              ))}
          </p>
        )}
        {error && <p className="mt-1 text-sm text-danger-600">{error}</p>}
      </div>

      <div className="flex flex-shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        {!done && task.dueDate && !task.inCalendar && calendarLabel && (
          <button
            type="button"
            onClick={() => void addToCalendar()}
            disabled={loading}
            aria-label={`Ajouter « ${task.title} » à ${calendarLabel}`}
            title={`Ajouter à ${calendarLabel}`}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            <CalendarIcon className="h-4 w-4" />
          </button>
        )}
        {!done && (
          <button
            type="button"
            onClick={() => {
              setDraft(toDraft(task));
              setEditing(true);
            }}
            disabled={loading}
            aria-label={`Modifier « ${task.title} »`}
            title="Modifier"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            <PencilIcon />
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={loading}
          aria-label={`Supprimer « ${task.title} »`}
          title="Supprimer"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-danger-50 hover:text-danger-700 disabled:opacity-50"
        >
          <TrashIcon />
        </button>
      </div>
    </li>
  );
}
