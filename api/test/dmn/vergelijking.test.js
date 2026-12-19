// Generated cases on both engines. `evaluate` compares every outcome with edge-rule-engine's
// (vergelijk.js), so this file only has to reach many different cases. The seed is fixed: a
// failure names its case and can be repeated.
import { OPERATON_REFERENCE_VERSION } from '@open-regels/edge-rule-engine';
import { beforeAll, expect, test } from 'vitest';

import { deploy, engineVersie } from './engine.js';
import { testModel, uitkomst } from './invoer.js';
import { generator, willekeurigeInvoer } from './willekeurig.js';

const AANTAL = 300;
const ZAAD = 2026;
const TEGELIJK = 4;

function gevallen(zaad, aantal) {
  const random = generator(zaad);
  return Array.from({ length: aantal }, () => willekeurigeInvoer(random));
}

/** The status of case `nummer` (from 1); a difference names the case. */
async function statusVan(geval, nummer) {
  try {
    return (await uitkomst(geval)).F12.status;
  } catch (error) {
    throw new Error(`case ${nummer} of seed ${ZAAD}: ${error.message}`, { cause: error });
  }
}

beforeAll(async () => {
  await deploy('vergelijking', [await testModel()]);
});

test('Operaton is the version edge-rule-engine is made for', async () => {
  expect((await engineVersie()).version).toBe(OPERATON_REFERENCE_VERSION);
});

test('the same seed gives the same cases', () => {
  expect(gevallen(ZAAD, 5)).toEqual(gevallen(ZAAD, 5));
  expect(gevallen(ZAAD, 5)).not.toEqual(gevallen(ZAAD + 1, 5));
});

test(`${AANTAL} generated cases give the same outcome on both engines`, async () => {
  const alle = gevallen(ZAAD, AANTAL);
  const statussen = [];
  for (let i = 0; i < alle.length; i += TEGELIJK) {
    const groep = alle.slice(i, i + TEGELIJK);
    statussen.push(...(await Promise.all(groep.map((g, j) => statusVan(g, i + j + 1)))));
  }
  expect(statussen).toHaveLength(AANTAL);
  // About the sample, not the engines: most cases must reach the amounts, and some must not, so
  // both paths are compared. About 81% do; the minimum leaves room for a change of the model.
  const berekend = statussen.filter((s) => s !== 'NIET_BEREKENBAAR').length;
  const steekproef = 'the engines agree, but too few or too many generated cases reach the amounts';
  expect(berekend, steekproef).toBeGreaterThanOrEqual(AANTAL * 0.6);
  expect(berekend, steekproef).toBeLessThan(AANTAL);
}, 120_000);
