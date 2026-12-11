// The BEREKEND path of `pa_prognose_2026` (plan Task 18; spec F12 rule 1). Parameter set 2026.1
// is not confirmed (D5), so the deployed model never gives BEREKEND. A test copy of the model
// (testkopie.js) sets only `bevestigd` to true, under its own decision keys, so the path can be
// tested without touching the model the API evaluates.
import { readdir, readFile } from 'node:fs/promises';

import { beforeAll, describe, expect, test } from 'vitest';

import { deploy, evaluate } from './engine.js';
import { invoer, model, testModel, uitkomst } from './invoer.js';
import { DMN_TEST_SUFFIX, dmnTestkopie, TEST_SUFFIX, testkopie } from './testkopie.js';

const ENTRY = 'pa_prognose_2026';
const TEST_ENTRY = `${ENTRY}${TEST_SUFFIX}`;
const RECYCLE_STEEL = 'b-p4tz';

/** The test copy's result context for the decision inputs (its variable keeps its name). */
const testUitkomst = async (inv) => (await evaluate(TEST_ENTRY, inv))[ENTRY];

describe('the DMN tests never deploy under the production keys (review I2)', () => {
  test('dmnTestkopie renames every decision id, reference and the definitions id; nothing else', async () => {
    const { xml } = await model();
    const kopie = dmnTestkopie(xml);

    const ids = [...xml.matchAll(/<decision id="([^"]+)"/g)].map(([, id]) => id);
    for (const id of ids) {
      expect(kopie).toContain(`<decision id="${id}${DMN_TEST_SUFFIX}" name="${id}"`);
      expect(kopie).not.toContain(`href="#${id}"`);
    }
    expect(kopie).toContain(`id="pa_prognose_2026_definitions${DMN_TEST_SUFFIX}"`);
    expect(kopie.replaceAll(DMN_TEST_SUFFIX + '"', '"')).toBe(xml);
    expect((await testModel()).xml).toBe(kopie);
  });

  test('no test file deploys the model file itself', async () => {
    const map = new URL('./', import.meta.url);
    const bestanden = (await readdir(map)).filter((naam) => naam.endsWith('.test.js'));
    expect(bestanden.length).toBeGreaterThan(5);
    for (const naam of bestanden) {
      const tekst = await readFile(new URL(naam, map), 'utf8');
      expect(tekst, naam).not.toMatch(/deploy\([^)]*\[\s*await model\(\)\s*\]/);
    }
  });
});

describe('testkopie', () => {
  test('renames every decision id and its references with _test; names stay', async () => {
    const { xml } = await model();
    const kopie = testkopie(xml);

    const ids = [...xml.matchAll(/<decision id="([^"]+)"/g)].map(([, id]) => id);
    expect(ids).toContain(ENTRY);
    for (const id of ids) {
      expect(kopie).toContain(`<decision id="${id}${TEST_SUFFIX}" name="${id}"`);
      expect(kopie).not.toContain(`href="#${id}"`);
    }
    // Every reference to a decision now points at a renamed decision.
    const verwijzingen = [...kopie.matchAll(/<requiredDecision href="#([^"]+)"/g)].map(
      ([, id]) => id
    );
    expect(verwijzingen.length).toBeGreaterThan(0);
    for (const id of verwijzingen) expect(id.endsWith(TEST_SUFFIX), id).toBe(true);
  });

  test('changes nothing but the ids and the one confirmation', async () => {
    const { xml } = await model();
    const kopie = testkopie(xml);

    expect(kopie).toMatch(/bevestigd: true,/);
    expect(kopie).not.toMatch(/bevestigd: false/);
    const terug = kopie
      .replaceAll(TEST_SUFFIX + '"', '"')
      .replace('bevestigd: true,', 'bevestigd: false,');
    expect(terug).toBe(xml);
  });

  test.each([
    ['no', 'id: "2026.1",'],
    ['a second', 'bevestigd: false, x: { bevestigd:false },'],
    ['a second, without a comma', 'bevestigd: false, x: { bevestigd: true }'],
  ])('refuses a model with %s bevestigd literal', async (_, vervanging) => {
    const { xml } = await model();
    expect(() => testkopie(xml.replace('bevestigd: false,', vervanging))).toThrow(/exactly one/);
  });

  test('refuses a model whose one literal is already true', async () => {
    const { xml } = await model();
    expect(() => testkopie(xml.replace('bevestigd: false,', 'bevestigd:true,'))).toThrow(
      /not false/
    );
  });
});

describe('BEREKEND with the confirmed parameter set (test copy)', () => {
  beforeAll(async () => {
    const { xml } = await model();
    await deploy('berekend', [{ name: `${TEST_ENTRY}.dmn`, xml: testkopie(xml) }]);
    // The model itself, for the comparison with the unconfirmed set.
    await deploy('prognose', [await testModel()]);
  });

  test('all sources BRON, the list confirmed and no ONBEKEND: BEREKEND', async () => {
    const uit = await testUitkomst(await invoer('bram', { compleet: true }));

    expect(uit.parameters.bevestigd).toBe(true);
    expect(uit.F12).toEqual({ status: 'BEREKEND', redenen: [], ontbrekend: [] });
    // Spec, golden values at 50000 (Bram without his lijfrente).
    expect(uit.F04.verzamelinkomen).toBe(50000);
    expect([uit.F06.nominaal, uit.F07.nominaal]).toEqual([908.57, 1467.3]);
    expect(uit.acties).toEqual([
      'controleer-loonheffingskorting',
      'overweeg-voorlopige-aanslag',
      'bereken-later-opnieuw',
    ]);
  });

  test('the same with a self-declared source: INDICATIEF, BURGEROPGAVE only', async () => {
    const uit = await testUitkomst(await invoer('bram', { metLijfrente: true, compleet: true }));

    expect(uit.F12).toEqual({
      status: 'INDICATIEF',
      redenen: [{ code: 'BURGEROPGAVE' }],
      ontbrekend: [],
    });
  });

  test('the same without the confirmed list: INDICATIEF, COMPLEETHEID_NIET_BEVESTIGD only', async () => {
    const uit = await testUitkomst(await invoer('bram', { compleet: false }));

    expect(uit.F12).toEqual({
      status: 'INDICATIEF',
      redenen: [{ code: 'COMPLEETHEID_NIET_BEVESTIGD' }],
      ontbrekend: [],
    });
  });

  test('the same with an ONBEKEND loonheffingskorting: INDICATIEF, LHK_ONBEKEND only', async () => {
    const uit = await testUitkomst(await invoer('lhk-onbekend', { compleet: true }));

    expect(uit.F12).toEqual({
      status: 'INDICATIEF',
      redenen: [{ code: 'LHK_ONBEKEND', bronId: RECYCLE_STEEL }],
      ontbrekend: [],
    });
  });

  test('confirming the set changes only the confirmation, the status and its reason', async () => {
    const inv = await invoer('bram', { compleet: true });
    const bevestigd = await testUitkomst(inv);
    const origineel = await uitkomst(inv);

    expect(origineel.F12).toEqual({
      status: 'INDICATIEF',
      redenen: [{ code: 'PARAMETERS_TE_BEVESTIGEN' }],
      ontbrekend: [],
    });
    const zonderStatus = (uit) => {
      const rest = { ...uit, parameters: { ...uit.parameters, bevestigd: null } };
      delete rest.F12;
      return rest;
    };
    expect(zonderStatus(bevestigd)).toEqual(zonderStatus(origineel));
  });
});
