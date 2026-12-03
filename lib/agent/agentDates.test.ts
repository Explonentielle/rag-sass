import { describe, it, expect } from 'vitest';
import { addToDate, computeDates, countWorkingDays, frenchHolidays, parseIsoDate } from '@/lib/agent/agentDates';

const d = (iso: string) => parseIsoDate(iso)!;

describe('parseIsoDate', () => {
  it('rejects impossible dates and other formats', () => {
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('30/11/2026')).toBeNull();
    expect(parseIsoDate('2026-11-30')).not.toBeNull();
  });
});

describe('frenchHolidays', () => {
  it('includes the moving holidays computed from Easter', () => {
    const h = frenchHolidays(2026); // Pâques 2026 : 5 avril
    expect(h.has('2026-04-06')).toBe(true); // lundi de Pâques
    expect(h.has('2026-05-14')).toBe(true); // Ascension
    expect(h.has('2026-05-25')).toBe(true); // lundi de Pentecôte
    expect(h.has('2026-07-14')).toBe(true);
    expect(h.size).toBe(11);
  });
});

describe('countWorkingDays', () => {
  it('skips weekends and public holidays', () => {
    // Semaine du 11 au 15 mai 2026 : jeudi 14 mai est l'Ascension.
    expect(countWorkingDays(d('2026-05-11'), d('2026-05-17'))).toBe(4);
    expect(countWorkingDays(d('2026-05-17'), d('2026-05-11'))).toBe(4);
  });
});

describe('addToDate', () => {
  it('keeps the end of month when the day does not exist', () => {
    expect(addToDate(d('2026-01-31'), 1, 'mois').toISOString().slice(0, 10)).toBe('2026-02-28');
    expect(addToDate(d('2024-02-29'), 1, 'annees').toISOString().slice(0, 10)).toBe('2025-02-28');
    expect(addToDate(d('2026-11-30'), -10, 'jours').toISOString().slice(0, 10)).toBe('2026-11-20');
  });
});

describe('computeDates', () => {
  it('gives a duration in days and in years, months and days', () => {
    expect(computeDates({ operation: 'ecart', debut: '2024-06-10', fin: '2026-11-30' })).toBe(
      'Du lundi 2024-06-10 au lundi 2026-11-30 : 903 jours, soit 2 ans, 5 mois et 20 jours.'
    );
  });

  it('explains what is wrong instead of failing', () => {
    expect(computeDates({ operation: 'ecart', debut: 'hier', fin: '2026-11-30' })).toContain('Date de début invalide');
    expect(computeDates({ operation: 'ajouter', debut: '2026-11-30', quantite: 2, unite: 'heures' })).toContain(
      'Unité inconnue'
    );
  });
});
