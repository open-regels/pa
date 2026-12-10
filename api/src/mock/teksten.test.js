import { describe, expect, it } from 'vitest';

import { bronNaam, euro, lhkNaam } from './teksten.js';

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

describe('euro', () => {
  it('formats whole euros without cents and other amounts with cents, with a plain space', () => {
    expect(euro(38883)).toBe('€ 38.883');
    expect(euro(10635.49)).toBe('€ 10.635,49');
  });
});
