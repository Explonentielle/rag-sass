import { describe, it, expect } from 'vitest';
import { checkSlot, freeSlotsForDay, parseParisDateTime, type BusyInterval } from '@/lib/calendar/calendarSlots';

// Lundi 30/11/2026, 8h à Paris.
const NOW = new Date('2026-11-30T07:00:00Z');
const busy: BusyInterval[] = [
  // Mardi 01/12, 10h00-11h00 à Paris.
  { start: new Date('2026-12-01T09:00:00Z'), end: new Date('2026-12-01T10:00:00Z') },
];

describe('parseParisDateTime', () => {
  it('reads a Paris local date and time', () => {
    expect(parseParisDateTime('2026-12-01T14:30')?.toISOString()).toBe('2026-12-01T13:30:00.000Z');
  });

  it('rejects malformed values', () => {
    expect(parseParisDateTime('demain 14h')).toBeNull();
    expect(parseParisDateTime('2026-02-30T10:00')).toBeNull();
  });
});

describe('checkSlot', () => {
  it('accepts a free slot during business hours', () => {
    expect(checkSlot(busy, parseParisDateTime('2026-12-01T14:00')!, 30, NOW)).toEqual({ ok: true });
  });

  it('refuses an overlapping slot', () => {
    expect(checkSlot(busy, parseParisDateTime('2026-12-01T10:30')!, 30, NOW)).toEqual({ ok: false, reason: 'busy' });
  });

  it('refuses evenings, weekends and slots too close to now', () => {
    expect(checkSlot(busy, parseParisDateTime('2026-12-01T17:45')!, 30, NOW)).toEqual({ ok: false, reason: 'outside_hours' });
    expect(checkSlot(busy, parseParisDateTime('2026-12-05T10:00')!, 30, NOW)).toEqual({ ok: false, reason: 'outside_hours' });
    expect(checkSlot(busy, parseParisDateTime('2026-11-30T08:30')!, 30, NOW)).toEqual({ ok: false, reason: 'past' });
  });
});

describe('freeSlotsForDay', () => {
  it('skips busy times and caps the list', () => {
    const slots = freeSlotsForDay(busy, '2026-12-01', 60, NOW);
    const times = slots.map((s) => s.toISOString());
    expect(times[0]).toBe('2026-12-01T08:00:00.000Z'); // 9h00
    expect(times).not.toContain('2026-12-01T09:00:00.000Z'); // 10h00, occupé
    expect(times).not.toContain('2026-12-01T08:30:00.000Z'); // 9h30-10h30 chevauche
    expect(slots.length).toBeLessThanOrEqual(8);
  });

  it('returns nothing on weekends', () => {
    expect(freeSlotsForDay([], '2026-12-05', 30, NOW)).toEqual([]);
  });
});
