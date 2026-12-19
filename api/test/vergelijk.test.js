// The comparison of the DMN tests (dmn/vergelijk.js): does it pass equal outcomes and name a
// difference? It needs no engine: Operaton's side is the stored result of Bram, which
// dmn/replay.test.js made on Operaton.
import { readFileSync } from 'node:fs';

import { beforeEach, describe, expect, test } from 'vitest';

import { alsVariabelen } from '../src/operaton/invoer.js';
import { invoerUitSpoor } from '../src/rekenen/spoor.js';
import { eersteVerschil, onthoud, vergelijkFout, vergelijkUitkomst } from './dmn/vergelijk.js';

const lees = (pad) => readFileSync(new URL(pad, import.meta.url), 'utf8');
const KEY = 'pa_prognose_2026';
// The one parameter line with the Zvw rate.
const ZVW_TARIEF = /\{ code: "zvwTarief", waarde: 4\.85,/;

const xml = lees('../../dmn/pa_prognose_2026.dmn');
const uitkomst = JSON.parse(lees('./fixtures/uitkomst-bram.json'));
const variabelen = alsVariabelen(invoerUitSpoor(JSON.parse(lees('./dmn/traces/bram.json')).invoer));

const ONGELDIG = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="ongeldig_model" name="ongeldig" namespace="http://camunda.org/schema/1.0/dmn">
  <decision id="ongeldig" name="ongeldig"><variable id="v" name="ongeldig" /><literalExpression id="l"><text>1 +</text></literalExpression></decision>
</definitions>`;

describe('the stored result of Bram', () => {
  beforeEach(() => onthoud(xml));

  test('is equal on edge-rule-engine', () => {
    expect(() => vergelijkUitkomst(KEY, variabelen, { [KEY]: uitkomst })).not.toThrow();
  });

  test('differs from a model with another Zvw rate, named by its path and both values', () => {
    const anders = xml.replace(ZVW_TARIEF, (m) => m.replace('4.85', '5'));
    expect(anders).not.toBe(xml);
    onthoud(anders);
    expect(() => vergelijkUitkomst(KEY, variabelen, { [KEY]: uitkomst })).toThrow(
      /pa_prognose_2026\.\S+: Operaton .+, edge-rule-engine .+/
    );
  });

  test('is a difference when Operaton gives an error', () => {
    expect(() => vergelijkFout(KEY, variabelen, 500)).toThrow(
      /Operaton 500, edge-rule-engine a result/
    );
  });
});

test('a key whose model was not deployed here fails', () => {
  expect(() => vergelijkUitkomst('onbekend', {}, {})).toThrow(/no model recorded for onbekend/);
  expect(() => vergelijkFout('onbekend', {}, 500)).toThrow(/no model recorded for onbekend/);
});

test('an error on both engines is equal when the status is', () => {
  onthoud(ONGELDIG);
  expect(() => vergelijkFout('ongeldig', {}, 500)).not.toThrow();
  expect(() => vergelijkFout('ongeldig', {}, 400)).toThrow(/Operaton 400, edge-rule-engine 500/);
  expect(() => vergelijkUitkomst('ongeldig', {}, { ongeldig: 1 })).toThrow(
    /Operaton a result, edge-rule-engine 500/
  );
});

describe('eersteVerschil', () => {
  test.each([
    [{ a: null }, {}, 'a'],
    [{ a: 0 }, { a: null }, 'a'],
    [{ a: [1, 2] }, { a: [1] }, 'a[1]'],
    [{ a: { b: 1 } }, { a: { b: 1.01 } }, 'a.b'],
  ])('eersteVerschil(%j, %j) is at %s', (a, b, pad) => {
    expect(eersteVerschil(a, b).pad).toBe(pad);
  });

  test('equal values have no difference, whatever the order of their fields', () => {
    expect(eersteVerschil({ a: 1, b: [null] }, { b: [null], a: 1 })).toBeNull();
  });
});
