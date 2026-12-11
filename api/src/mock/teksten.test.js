import { describe, expect, it } from 'vitest';

import { bronNaam, euro, INVOERWAARDEN, lhkNaam } from './teksten.js';

describe('names of income sources', () => {
  it('names a source as the contract examples do', () => {
    expect(bronNaam('LIJFRENTE', 'Verzekeraar Zekerheid')).toBe(
      'Lijfrente — Verzekeraar Zekerheid'
    );
    expect(lhkNaam('AOW', 'SVB')).toBe('SVB — AOW');
  });

  it.each([['LOON'], ['toString'], ['constructor'], ['__proto__']])(
    'has no name for the type %s, not even one from the prototype',
    (type) => {
      expect(() => bronNaam(type, 'X')).toThrow(`No text for income type ${type}`);
    }
  );
});

describe('the trace’s input values in words (screen 6b)', () => {
  const bronnen = [
    { bronId: 'b-7m2x', naam: 'Pensioen — Metabo BV', uitvoerder: 'Metabo BV' },
    { bronId: 'b-9fwd', naam: null, uitvoerder: null },
  ];
  const context = (bronId) => ({ bronId, bronVan: (id) => bronnen.find((b) => b.bronId === id) });

  it.each([
    ['D06', 'AOW', 'AOW'],
    ['D06', 'PENSIOEN', 'Pensioen'],
    ['D06', 'LIJFRENTE', 'Lijfrente'],
    ['D10', 'JA', 'Ja'],
    ['D10', 'NEE', 'Nee'],
    ['D10', 'ONBEKEND', 'Onbekend'],
  ])('writes %s %s as %s', (gegeven, waarde, tekst) => {
    expect(INVOERWAARDEN[gegeven](waarde, context())).toBe(tekst);
  });

  // Owner, 11 December 2026 (Task 30a, I1): an empty end date is an open-ended relation.
  it('writes an empty end date as none, and a given one not at all (it is a date)', () => {
    expect(INVOERWAARDEN.D08(null, context())).toBe('Geen einddatum');
    expect(INVOERWAARDEN.D08('2026-06-30', context())).toBeUndefined();
  });

  it('writes a payer alias as the name of the source’s payer', () => {
    expect(INVOERWAARDEN.D09('P2', context('b-7m2x'))).toBe('Metabo BV');
  });

  it('writes a scenario B instance as its source’s name, and none chosen as such (M1)', () => {
    expect(INVOERWAARDEN.scenarioBInstantie('b-7m2x', context())).toBe('Pensioen — Metabo BV');
    expect(INVOERWAARDEN.scenarioBInstantie(null, context())).toBe('Niet gekozen');
  });

  it.each([
    ['D06', null, undefined],
    ['D06', 'toString', undefined],
    ['D10', null, undefined],
    ['D10', '__proto__', undefined],
    ['D09', null, 'b-7m2x'],
    ['D09', 'P3', 'b-9fwd'],
    ['scenarioBInstantie', 'b-9fwd', undefined],
    ['scenarioBInstantie', 'b-nope', undefined],
  ])('has no words for %s %s (source %s): a missing value stays missing', (g, waarde, bronId) => {
    expect(INVOERWAARDEN[g](waarde, context(bronId))).toBeUndefined();
  });
});

describe('euro', () => {
  it('formats whole euros without cents and other amounts with cents, with a plain space', () => {
    expect(euro(38883)).toBe('€ 38.883');
    expect(euro(10635.49)).toBe('€ 10.635,49');
  });
});
