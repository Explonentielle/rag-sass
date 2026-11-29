'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import TaskFields, { draftToPayload, type TaskDraft } from '@/components/TaskFields';
import { describeFailedResponse } from '@/lib/userErrors';
import { formatDue, isTaskOverdue, normalizeTime, reminderLabel } from '@/lib/taskDates';
import type { TaskPriority, TaskStatus } from '@/types/database';

export interface TaskRowData {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  remindBeforeMinutes: number | null;
  status: TaskStatus;
  /** Assistant d'où vient la tâche (réunion enregistrée), s'il y en a un. */
  sourceName: string | null;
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

export default function TaskRow({ task }: { task: TaskRowData }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<TaskDraft>(() => toDraft(task));
  const [error, setError] = useState<string | null>(null);

  const done = task.status === 'done';
  const overdue = !done && isTaskOverdue(task.dueDate, task.dueTime);
  const reminder = !done ? reminderLabel(task.remindBeforeMinutes) : null;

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

  async function handleDelete() {
    if (!confirm('Supprimer cette tâche ?')) return;
    await send('DELETE');
  }

  if (editing) {
    return (
      <div className="space-y-3 bg-slate-50 px-5 py-4">
        <TaskFields idPrefix={`task-${task.id}`} value={draft} onChange={setDraft} disabled={loading} />
        <div className="flex flex-wrap justify-end gap-2">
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
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="px-5 py-4 text-sm">
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={done}
          onChange={() => void send('PATCH', { status: done ? 'pending' : 'done' })}
          disabled={loading}
          aria-label={done ? `Marquer « ${task.title} » comme à faire` : `Marquer « ${task.title} » comme faite`}
          className="mt-0.5 h-4 w-4 flex-shrink-0 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`break-words font-medium ${done ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
              {task.title}
            </p>
            {!done && task.priority === 'high' && <Badge tone="amber">Prioritaire</Badge>}
            {overdue && <Badge tone="red">En retard</Badge>}
          </div>
          {task.description && (
            <p className={`mt-1 whitespace-pre-line break-words ${done ? 'text-slate-400' : 'text-slate-600'}`}>
              {task.description}
            </p>
          )}
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
            {task.dueDate && (
              <span className={overdue ? 'font-medium text-red-600' : undefined}>
                Échéance : {formatDue(task.dueDate, task.dueTime)}
              </span>
            )}
            {reminder && <span>{reminder}</span>}
            {task.sourceName && <span>Relevée dans : {task.sourceName}</span>}
          </p>
          {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
        </div>
        <div className="flex flex-shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setDraft(toDraft(task));
              setEditing(true);
            }}
            disabled={loading}
            className="rounded-full px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            Modifier
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={loading}
            className="rounded-full px-2.5 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
          >
            Supprimer
          </button>
        </div>
      </div>
    </div>
  );
}
