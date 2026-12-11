import { describe, expect, it } from 'vitest';

import { leesBedrag } from './bedrag.js';

const NBSP = String.fromCharCode(0xa0);

describe('leesBedrag', () => {
  it.each([
    ['5000', 500000],
    ['5000,50', 500050],
    ['5000,5', 500050],
    ['5.000,50', 500050],
    ['5.000', 500000],
    ['€ 5.000', 500000],
    ['€5.000', 500000],
    ['€ 5.000,50', 500050],
    ['  5000  ', 500000],
    [`${NBSP}€${NBSP}5000 `, 500000],
    ['162,48', 16248],
    ['0', 0],
    ['0,00', 0],
    ['1.234.567,89', 123456789],
  ])('reads %j as %d cents', (tekst, centen) => {
    expect(leesBedrag(tekst)).toEqual({ centen });
  });

  it.each([[''], ['   '], [undefined], [null], ['€'], ['€ ']])('reads %j as empty', (tekst) => {
    expect(leesBedrag(tekst)).toEqual({ fout: 'leeg' });
  });

  it.each([
    ['abc'],
    ['5.0.0'],
    ['5,000.50'],
    ['5000.50'],
    ['50.00'],
    ['-5000'],
    ['−5000'],
    ['5000,505'],
    ['5000,'],
    [',50'],
    ['5 000'],
    ['5.00.000'],
    ['€ -5'],
    ['5000 €'],
    ['1e3'],
    ['12345678901234567890'],
    ['123456789012345678901'],
  ])('rejects %j', (tekst) => {
    expect(leesBedrag(tekst)).toEqual({ fout: 'ongeldig' });
  });

  it('rejects anything but a string', () => {
    expect(leesBedrag(5000)).toEqual({ fout: 'ongeldig' });
    expect(leesBedrag({})).toEqual({ fout: 'ongeldig' });
  });
});
