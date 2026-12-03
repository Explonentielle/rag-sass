import { describe, it, expect } from 'vitest';
import {
  addDays,
  dueInstant,
  formatDue,
  hourInParis,
  isTaskOverdue,
  isValidDueDate,
  isValidDueTime,
  normalizeTime,
  parisLocalToInstant,
  reminderInstant,
  reminderLabel,
  todayInParis,
} from '@/lib/tasks/taskDates';

describe('isValidDueDate / isValidDueTime', () => {
  it('accepts real calendar dates only', () => {
    expect(isValidDueDate('2026-11-20')).toBe(true);
    expect(isValidDueDate('2028-02-29')).toBe(true);
    expect(isValidDueDate('2026-02-29')).toBe(false);
    expect(isValidDueDate('2026-13-01')).toBe(false);
    expect(isValidDueDate('20/11/2026')).toBe(false);
  });

  it('accepts HH:MM on 24 hours only', () => {
    expect(isValidDueTime('09:30')).toBe(true);
    expect(isValidDueTime('23:59')).toBe(true);
    expect(isValidDueTime('24:00')).toBe(false);
    expect(isValidDueTime('9:30')).toBe(false);
  });
});

describe('Paris time conversion', () => {
  it('uses UTC+1 in winter and UTC+2 in summer', () => {
    expect(parisLocalToInstant('2026-11-20', '15:00').toISOString()).toBe('2026-11-20T14:00:00.000Z');
    expect(parisLocalToInstant('2026-07-01', '15:00').toISOString()).toBe('2026-07-01T13:00:00.000Z');
  });

  it('follows the daylight saving changes', () => {
    expect(parisLocalToInstant('2026-03-29', '12:00').toISOString()).toBe('2026-03-29T10:00:00.000Z');
    expect(parisLocalToInstant('2026-10-25', '12:00').toISOString()).toBe('2026-10-25T11:00:00.000Z');
  });

  it('reads today and the hour in Paris, not in UTC', () => {
    const lateEveningUtc = new Date('2026-11-20T23:30:00Z');
    expect(todayInParis(lateEveningUtc)).toBe('2026-11-21');
    expect(hourInParis(lateEveningUtc)).toBe(0);
  });

  it('adds days across month boundaries', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('dueInstant / reminderInstant', () => {
  it('falls back to 09:00 when the task has a date but no time', () => {
    expect(dueInstant('2026-11-20', null).toISOString()).toBe('2026-11-20T08:00:00.000Z');
  });

  it('accepts the HH:MM:SS format returned by Postgres', () => {
    expect(normalizeTime('15:00:00')).toBe('15:00');
    expect(dueInstant('2026-11-20', '15:00:00').toISOString()).toBe('2026-11-20T14:00:00.000Z');
  });

  it('subtracts the reminder delay from the due instant', () => {
    expect(reminderInstant('2026-11-20', '15:00', 0)?.toISOString()).toBe('2026-11-20T14:00:00.000Z');
    expect(reminderInstant('2026-11-20', '15:00', 60)?.toISOString()).toBe('2026-11-20T13:00:00.000Z');
    expect(reminderInstant('2026-11-20', '15:00', 1440)?.toISOString()).toBe('2026-11-19T14:00:00.000Z');
  });

  it('returns null without a reminder or without a due date', () => {
    expect(reminderInstant('2026-11-20', '15:00', null)).toBeNull();
    expect(reminderInstant(null, null, 60)).toBeNull();
  });
});

describe('isTaskOverdue', () => {
  const now = new Date('2026-11-20T14:30:00Z'); // 15h30 à Paris

  it('treats a task without time as due all day', () => {
    expect(isTaskOverdue('2026-11-20', null, now)).toBe(false);
    expect(isTaskOverdue('2026-11-19', null, now)).toBe(true);
  });

  it('compares the exact time when there is one', () => {
    expect(isTaskOverdue('2026-11-20', '15:00', now)).toBe(true);
    expect(isTaskOverdue('2026-11-20', '16:00', now)).toBe(false);
  });

  it('never flags a task without due date', () => {
    expect(isTaskOverdue(null, null, now)).toBe(false);
  });
});

describe('formatDue / reminderLabel', () => {
  const now = new Date('2026-11-20T10:00:00Z'); // vendredi 20/11/2026

  it('uses relative words for the nearest days', () => {
    expect(formatDue('2026-11-20', null, now)).toBe("aujourd'hui");
    expect(formatDue('2026-11-21', '15:00', now)).toBe('demain à 15h00');
    expect(formatDue('2026-11-19', null, now)).toBe('hier');
  });

  it('names the weekday within the coming week and prints the full date beyond', () => {
    expect(formatDue('2026-11-24', null, now)).toBe('mardi 24/11');
    expect(formatDue('2026-12-15', null, now)).toBe('15/12/2026');
  });

  it('labels the reminder only when there is one', () => {
    expect(reminderLabel(60)).toBe('Rappel : 1 h avant');
    expect(reminderLabel(null)).toBeNull();
  });
});
