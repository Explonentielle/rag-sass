import { describe, it, expect } from 'vitest';
import {
  buildReminderEmail,
  groupByRecipient,
  selectDueReminders,
  selectOverdueDigest,
  type ReminderTask,
} from '@/lib/tasks/taskReminderRules';

function task(overrides: Partial<ReminderTask>): ReminderTask {
  return {
    id: 't1',
    organizationId: 'org1',
    createdBy: 'user1',
    title: 'Envoyer le devis',
    dueDate: '2026-11-20',
    dueTime: '15:00',
    remindBeforeMinutes: 0,
    reminderSentAt: null,
    overdueNotifiedOn: null,
    chatbotName: null,
    reminderEmail: null,
    ...overrides,
  };
}

// 20/11/2026, 14h30 à Paris
const NOW = new Date('2026-11-20T13:30:00Z');

describe('selectDueReminders', () => {
  it('picks a task whose reminder moment has come', () => {
    expect(selectDueReminders([task({ remindBeforeMinutes: 60 })], NOW)).toHaveLength(1);
  });

  it('waits until the reminder moment', () => {
    expect(selectDueReminders([task({ remindBeforeMinutes: 0 })], NOW)).toHaveLength(0);
  });

  it('never reminds twice, nor without a reminder or a date', () => {
    const tasks = [
      task({ id: 'a', remindBeforeMinutes: 60, reminderSentAt: '2026-11-20T13:00:00Z' }),
      task({ id: 'b', remindBeforeMinutes: null }),
      task({ id: 'c', dueDate: null, dueTime: null }),
    ];
    expect(selectDueReminders(tasks, NOW)).toEqual([]);
  });

  it('reminds a task without time at 09:00, or the day before', () => {
    expect(selectDueReminders([task({ dueTime: null })], NOW)).toHaveLength(1);
    expect(selectDueReminders([task({ dueDate: '2026-11-21', dueTime: null, remindBeforeMinutes: 1440 })], NOW)).toHaveLength(1);
    expect(selectDueReminders([task({ dueDate: '2026-11-21', dueTime: null, remindBeforeMinutes: 60 })], NOW)).toHaveLength(0);
  });
});

describe('selectOverdueDigest', () => {
  it('lists tasks due on a previous day, once a day', () => {
    const tasks = [
      task({ id: 'late', dueDate: '2026-11-18' }),
      task({ id: 'already', dueDate: '2026-11-18', overdueNotifiedOn: '2026-11-20' }),
      task({ id: 'today', dueDate: '2026-11-20', dueTime: '08:00' }),
      task({ id: 'silent', dueDate: '2026-11-18', remindBeforeMinutes: null }),
    ];
    expect(selectOverdueDigest(tasks, NOW, new Set()).map((t) => t.id)).toEqual(['late']);
  });

  it('waits for the morning and skips tasks already reminded in this run', () => {
    const late = task({ dueDate: '2026-11-18' });
    expect(selectOverdueDigest([late], new Date('2026-11-20T05:00:00Z'), new Set())).toEqual([]);
    expect(selectOverdueDigest([late], NOW, new Set(['t1']))).toEqual([]);
  });
});

describe('groupByRecipient', () => {
  it('sends to the creator, or to the organization admins when the creator is unknown', () => {
    const groups = groupByRecipient([
      task({ id: 'a' }),
      task({ id: 'b' }),
      task({ id: 'c', createdBy: null }),
    ]);
    expect([...groups.keys()]).toEqual(['user:user1', 'org:org1']);
    expect(groups.get('user:user1')).toHaveLength(2);
  });

  it("prefers the reminder address set on the task's corpus", () => {
    const groups = groupByRecipient([
      task({ id: 'a', reminderEmail: 'Equipe@exemple.fr' }),
      task({ id: 'b', createdBy: null, reminderEmail: 'equipe@exemple.fr' }),
    ]);
    expect([...groups.keys()]).toEqual(['email:equipe@exemple.fr']);
  });
});

describe('buildReminderEmail', () => {
  it('names the task in the subject when there is only one', () => {
    const { subject, body } = buildReminderEmail([task({})], [], NOW);
    expect(subject).toBe('Rappel : Envoyer le devis');
    expect(body).toContain("- Envoyer le devis (aujourd'hui à 15h00)");
  });

  it('separates reminders from overdue tasks', () => {
    const { subject, body } = buildReminderEmail(
      [task({})],
      [task({ id: 'b', title: 'Relancer Martin', dueDate: '2026-11-19', dueTime: null, chatbotName: 'Réunions' })],
      NOW
    );
    expect(subject).toBe('Rappel : 2 actions à traiter');
    expect(body).toMatch(/À faire :[\s\S]*En retard :\n- Relancer Martin \(hier\) · Réunions/);
  });

  it('counts overdue tasks when there is no reminder', () => {
    expect(buildReminderEmail([], [task({}), task({ id: 'b' })], NOW).subject).toBe('2 actions en retard');
  });
});
