import { describe, it, expect } from 'vitest';
import { normalizeTaskInput, normalizeTaskInputs, parseTaskPatch, TASK_BATCH_MAX, TASK_TITLE_MAX } from '@/lib/tasks/taskInput';

const CHATBOT_ID = '30c91daa-ca66-4ebc-b639-9d20d55bdbbf';

describe('normalizeTaskInput', () => {
  it('keeps a complete valid task', () => {
    expect(
      normalizeTaskInput({
        title: '  Envoyer le devis ',
        description: 'À Martin',
        dueDate: '2026-11-21',
        dueTime: '15:00',
        priority: 'high',
        remindBeforeMinutes: 60,
        chatbotId: CHATBOT_ID,
      })
    ).toEqual({
      title: 'Envoyer le devis',
      description: 'À Martin',
      dueDate: '2026-11-21',
      dueTime: '15:00',
      priority: 'high',
      remindBeforeMinutes: 60,
      chatbotId: CHATBOT_ID,
    });
  });

  it('rejects a task without a usable title', () => {
    expect(normalizeTaskInput({ title: '   ' })).toBeNull();
    expect(normalizeTaskInput({})).toBeNull();
    expect(normalizeTaskInput(null)).toBeNull();
    expect(normalizeTaskInput('texte')).toBeNull();
  });

  it('truncates a very long title instead of refusing it', () => {
    const task = normalizeTaskInput({ title: 'a'.repeat(TASK_TITLE_MAX + 50) });
    expect(task?.title).toHaveLength(TASK_TITLE_MAX);
  });

  it('drops an invalid date, and with it the time and the reminder', () => {
    const task = normalizeTaskInput({
      title: 'x',
      dueDate: '2026-02-30',
      dueTime: '10:00',
      remindBeforeMinutes: 60,
    });
    expect(task).toMatchObject({ dueDate: null, dueTime: null, remindBeforeMinutes: null });
  });

  it('ignores a time without a date and an unsupported reminder delay', () => {
    expect(normalizeTaskInput({ title: 'x', dueTime: '10:00' })?.dueTime).toBeNull();
    expect(
      normalizeTaskInput({ title: 'x', dueDate: '2026-11-21', remindBeforeMinutes: 7 })?.remindBeforeMinutes
    ).toBeNull();
  });

  it('defaults to a normal priority and ignores a malformed assistant id', () => {
    const task = normalizeTaskInput({ title: 'x', priority: 'urgent', chatbotId: 'pas-un-uuid' });
    expect(task).toMatchObject({ priority: 'normal', chatbotId: null });
  });
});

describe('normalizeTaskInputs', () => {
  it('skips invalid entries and caps the batch size', () => {
    const many = Array.from({ length: TASK_BATCH_MAX + 5 }, (_, i) => ({ title: `Tâche ${i}` }));
    expect(normalizeTaskInputs([{ title: '' }, ...many])).toHaveLength(TASK_BATCH_MAX);
  });

  it('returns an empty list for anything that is not an array', () => {
    expect(normalizeTaskInputs({ title: 'x' })).toEqual([]);
  });
});

describe('parseTaskPatch', () => {
  it('keeps only the fields that are present', () => {
    expect(parseTaskPatch({ status: 'done' })).toEqual({ patch: { status: 'done' } });
    expect(parseTaskPatch({ title: ' Nouveau ', priority: 'high' })).toEqual({
      patch: { title: 'Nouveau', priority: 'high' },
    });
  });

  it('clears the time and the reminder when the date is removed', () => {
    expect(parseTaskPatch({ dueDate: null })).toEqual({
      patch: { dueDate: null, dueTime: null, remindBeforeMinutes: null },
    });
  });

  it('reports an invalid value rather than ignoring it', () => {
    expect(parseTaskPatch({ status: 'archived' })).toHaveProperty('error');
    expect(parseTaskPatch({ title: '  ' })).toHaveProperty('error');
    expect(parseTaskPatch({ dueDate: '2026-13-01' })).toHaveProperty('error');
    expect(parseTaskPatch({ dueTime: '25:00' })).toHaveProperty('error');
    expect(parseTaskPatch({ remindBeforeMinutes: 5 })).toHaveProperty('error');
    expect(parseTaskPatch({})).toHaveProperty('error');
  });
});
