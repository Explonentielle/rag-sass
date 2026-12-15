import { describe, expect, it } from 'vitest';
import { departsWithin, displayDay, parseDepartureDates, parseIsoDay, requestedPeriod } from '@/lib/catalog/dates';

const on = (iso: string) => requestedPeriod([iso])!;
const between = (a: string, b: string) => requestedPeriod([a, b])!;

describe('departsWithin (roadmap V2 P3.11)', () => {
  it('reads weekly departures, with or without a season', () => {
    // Le 13 février 2027 est un samedi.
    expect(departsWithin('tous les samedis de janvier à mars 2027', on('2027-02-13'))).toBe(true);
    expect(departsWithin('tous les samedis de janvier à mars 2027', on('2027-02-14'))).toBe(false);
    expect(departsWithin('tous les samedis de mai à septembre 2027', on('2027-02-13'))).toBe(false);
    expect(departsWithin('tous les samedis', on('2027-02-13'))).toBe(true);
    expect(departsWithin('tous les vendredis', on('2027-02-13'))).toBe(false);
    expect(departsWithin("tous les samedis d'avril à octobre 2027", on('2027-04-03'))).toBe(true);
  });

  it('reads seasons that cross the new year', () => {
    expect(departsWithin('tous les samedis de décembre à avril', on('2027-02-13'))).toBe(true);
    expect(departsWithin("tous les jours d'octobre à avril", on('2027-02-13'))).toBe(true);
    expect(departsWithin("tous les jours d'octobre à avril", on('2027-07-14'))).toBe(false);
  });

  it('reads lists of dates, the final year applying to all', () => {
    expect(departsWithin('8 et 22 janvier, 5 février 2027', on('2027-01-22'))).toBe(true);
    expect(departsWithin('3, 10, 17 et 24 février 2027', on('2027-02-17'))).toBe(true);
    expect(departsWithin('3, 10, 17 et 24 février 2027', on('2027-02-13'))).toBe(false);
    expect(departsWithin('15 juin, 13 juillet et 17 août 2027', on('2027-07-13'))).toBe(true);
    expect(departsWithin('16 janvier et 13 février 2027', on('2027-02-13'))).toBe(true);
    expect(departsWithin('13 février 2028', on('2027-02-13'))).toBe(false);
  });

  it('reads all-year departures and exceptions', () => {
    expect(departsWithin("toute l'année", on('2027-02-13'))).toBe(true);
    expect(departsWithin('toutes dates', on('2027-08-01'))).toBe(true);
    expect(departsWithin('tous les jours', on('2027-02-13'))).toBe(true);
    // Le 15 février 2027 est un lundi.
    expect(departsWithin('tous les jours sauf lundi', on('2027-02-15'))).toBe(false);
    expect(departsWithin('tous les jours sauf lundi', on('2027-02-16'))).toBe(true);
  });

  it('checks a whole period', () => {
    expect(departsWithin('4 octobre 2027', between('2027-10-01', '2027-10-31'))).toBe(true);
    expect(departsWithin('7 novembre 2027', between('2027-10-01', '2027-10-31'))).toBe(false);
  });

  it('reads dates written in figures, as exported from a spreadsheet', () => {
    expect(departsWithin('11/01/2027, 08/02/2027, 15/11/2027', between('2027-02-01', '2027-02-28'))).toBe(true);
    expect(departsWithin('11/01/2027, 15/11/2027', between('2027-02-01', '2027-02-28'))).toBe(false);
    expect(departsWithin('2027-02-08', on('2027-02-08'))).toBe(true);
  });

  it('reads periods, every day or one day a week', () => {
    // Le 13 février 2027 est un samedi.
    expect(departsWithin('Tous les samedis du 06/03/2027 au 26/06/2027', on('2027-03-13'))).toBe(true);
    expect(departsWithin('Tous les samedis du 06/03/2027 au 26/06/2027', on('2027-03-14'))).toBe(false);
    expect(departsWithin('Tous les samedis du 06/03/2027 au 26/06/2027', on('2027-02-13'))).toBe(false);
    expect(departsWithin('Départ libre du 01/03/2027 au 30/11/2027', between('2027-07-01', '2027-07-31'))).toBe(true);
    expect(departsWithin('Tous les jours du 01/01/2027 au 31/12/2027', on('2027-08-15'))).toBe(true);
    expect(departsWithin('du 1er mars 2027 au 30 novembre 2027', on('2027-12-01'))).toBe(false);
  });

  it('cannot read vague dates', () => {
    expect(parseDepartureDates('selon le circuit')).toBeNull();
    expect(departsWithin('selon disponibilité', on('2027-02-13'))).toBeNull();
  });
});

describe('requested days', () => {
  it('accepts ISO days only, in any order', () => {
    expect(parseIsoDay('2027-02-30')).toBeNull();
    expect(parseIsoDay('13/02/2027')).toBeNull();
    const period = requestedPeriod(['2027-02-28', '2027-02-01'])!;
    expect(period.start.toISOString().slice(0, 10)).toBe('2027-02-01');
    expect(period.end.toISOString().slice(0, 10)).toBe('2027-02-28');
    expect(requestedPeriod(['février'])).toBeNull();
    expect(displayDay('2027-02-13')).toBe('13/02/2027');
  });
});
