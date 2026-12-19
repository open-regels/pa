// The fictional earlier version 2026.1 (publications/2026.1): the current rules, plus a made-up
// exemption of € 10.000 for the Zvw contribution. `evaluate` also compares every outcome with
// edge-rule-engine's. Deployed under its own decision keys, like every test copy (testkopie.js).
import { readFile } from 'node:fs/promises';

import { beforeAll, describe, expect, test } from 'vitest';

import { deploy, evaluate } from './engine.js';
import { invoer, testModel, uitkomst } from './invoer.js';
import { hernoem } from './testkopie.js';

const ENTRY = 'pa_prognose_2026';
const SUFFIX = '_versietest';
const MODEL = new URL('../../../publications/2026.1/pa_prognose_2026.dmn', import.meta.url);
const SVB = 'b-3k9q';

const eerder = async (inv) => (await evaluate(`${ENTRY}${SUFFIX}`, inv))[ENTRY];

/** Bram's inputs with one AOW source of `bruto` for the whole year, everything received. */
async function metInkomen(bruto) {
  const inv = await invoer('bram', { compleet: true });
  const svb = inv.bronnen.find((b) => b.bronId === SVB);
  return { ...inv, bronnen: [{ ...svb, brutoGerealiseerd: bruto, brutoVerwacht: 0 }] };
}

beforeAll(async () => {
  const xml = hernoem(await readFile(MODEL, 'utf8'), SUFFIX);
  await deploy('versie-2026-1', [{ name: `${ENTRY}${SUFFIX}.dmn`, xml }]);
  await deploy('prognose', [await testModel()]);
});

test.each([
  [0, 0],
  [9999.99, 0],
  [10000, 0],
  [10001, 0.05], // 4.85 % × 1 = 0.0485
  [50000, 1940], // 4.85 % × 40000
  [79409, 3366.34], // 4.85 % × 69409 = 3366.3365
  [100000, 3366.34], // the maximum counts before the exemption
])('Zvw contribution on an income of %d: %d', async (inkomen, zvw) => {
  expect((await eerder(await metInkomen(inkomen))).zvw.verschuldigd).toBe(zvw);
});

describe('Bram with his lijfrente', () => {
  test('pays € 485,00 less than with the current rules, all of it Zvw', async () => {
    const inv = await invoer('bram', { metLijfrente: true, compleet: true });
    const oud = await eerder(inv);
    const nu = await uitkomst(inv);

    expect([nu.parameters.id, oud.parameters.id]).toEqual(['2026.2', '2026.1']);
    expect([nu.zvw.verschuldigd, oud.zvw.verschuldigd]).toEqual([2667.5, 2182.5]);
    expect([nu.scenarios.A.saldo, oud.scenarios.A.saldo]).toEqual([10635.49, 10150.49]);
    for (const regel of ['F04', 'F05', 'F06', 'F07', 'F08', 'F09', 'F11', 'F12', 'acties']) {
      expect(oud[regel], regel).toEqual(nu[regel]);
    }
  });
});

test('a missing income gives no contribution, never 0', async () => {
  const inv = await metInkomen(50000);
  inv.bronnen[0].brutoGerealiseerd = null;
  expect((await eerder(inv)).zvw).toBeNull();
});
