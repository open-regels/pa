import { describe, expect, it } from 'vitest';

import { formatBedrag, formatDatum, formatGetal, formatLand, formatProcent } from './format';

// Intl puts a no-break space between the euro sign and the amount; a negative amount starts
// with a minus sign (U+2212) and a no-break space, so it never breaks from the amount.
const NBSP = '\u00a0';
const MIN = '\u2212';

describe('formatBedrag', () => {
  it('keeps the cents of an amount that has them', () => {
    expect(formatBedrag(10635.49)).toBe(`€${NBSP}10.635,49`);
    expect(formatBedrag(12994.16)).toBe(`€${NBSP}12.994,16`);
    expect(formatBedrag(37.5)).toBe(`€${NBSP}37,50`);
  });

  it('formats a whole amount without decimals', () => {
    expect(formatBedrag(55000)).toBe(`€${NBSP}55.000`);
    expect(formatBedrag(0)).toBe(`€${NBSP}0`);
  });

  it('puts a minus sign before the euro sign of a negative amount', () => {
    expect(formatBedrag(-1466.12)).toBe(`${MIN}${NBSP}€${NBSP}1.466,12`);
    expect(formatBedrag(-3560.05)).toBe(`${MIN}${NBSP}€${NBSP}3.560,05`);
  });
});

describe('formatBedrag with cents', () => {
  it('always writes the cents', () => {
    expect(formatBedrag(2425, { centen: true })).toBe(`€${NBSP}2.425,00`);
    expect(formatBedrag(0, { centen: true })).toBe(`€${NBSP}0,00`);
    expect(formatBedrag(12994.16, { centen: true })).toBe(`€${NBSP}12.994,16`);
  });

  it('puts a minus sign before the euro sign of a negative amount', () => {
    expect(formatBedrag(-1466.12, { centen: true })).toBe(`${MIN}${NBSP}€${NBSP}1.466,12`);
    expect(formatBedrag(-2425, { centen: true })).toBe(`${MIN}${NBSP}€${NBSP}2.425,00`);
  });

  // JSON can carry a negative zero (`-0.0`), which Intl would write as `€ -0,00`: zero has no
  // sign (owner, 10 December 2026, Task 21).
  it('writes a negative zero without a sign', () => {
    expect(formatBedrag(-0, { centen: true })).toBe(`€${NBSP}0,00`);
    expect(formatBedrag(JSON.parse('-0.0') as number, { centen: true })).toBe(`€${NBSP}0,00`);
    expect(formatBedrag(-0)).toBe(`€${NBSP}0`);
  });
});

describe('formatDatum', () => {
  it('formats a date as day, month and year in Dutch', () => {
    expect(formatDatum('2026-08-31')).toBe('31 augustus 2026');
    expect(formatDatum('1958-05-12')).toBe('12 mei 1958');
  });
});

describe('formatLand', () => {
  it('writes an ISO 3166 country code as its Dutch name', () => {
    expect(formatLand('NL')).toBe('Nederland');
    expect(formatLand('BE')).toBe('België');
  });
});

// Screen 6b's trace: a decision input as the decision received it, and a parameter in percent.
describe('formatGetal', () => {
  it('writes a number with a decimal comma, every decimal kept and no thousands separator', () => {
    expect(formatGetal(402.55)).toBe('402,55');
    expect(formatGetal(13850)).toBe('13850');
    expect(formatGetal(2026)).toBe('2026');
    expect(formatGetal(0)).toBe('0');
  });
});

describe('formatProcent', () => {
  it('writes a percentage as the API sends it, not divided by 100', () => {
    expect(formatProcent(17.85)).toBe('17,85%');
    expect(formatProcent(3.195)).toBe('3,195%');
    expect(formatProcent(0)).toBe('0%');
  });
});
