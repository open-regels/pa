// DMN inputs for the DMN tests, built by the API's own code from the API's own mock: the
// scenario's sources gathered by `verzamelGegevens`, turned into the decision inputs by
// `toInvoer` (the plain values `toVariables` sends; engine.js `evaluate` wraps each context or
// list as a Json variable, the same format). So a DMN test sees exactly what the API sends.
import { readFile } from 'node:fs/promises';

import { toInvoer } from '../../src/operaton/invoer.js';
import { verzamelGegevens } from '../../src/sources/gegevens.js';
import { evaluate } from './engine.js';
import { DMN_TEST_SUFFIX, dmnTestkopie } from './testkopie.js';

const MODEL = new URL('../../../dmn/pa_prognose_2026.dmn', import.meta.url);
const ENTRY = 'pa_prognose_2026';
/** The entry decision's key in the DMN tests' copy (testkopie.js): never the production key. */
export const TEST_ENTRY = `${ENTRY}${DMN_TEST_SUFFIX}`;

/** The model file as deployed: `dmn/pa_prognose_2026.dmn`. */
export async function model() {
  return { name: 'pa_prognose_2026.dmn', xml: await readFile(MODEL, 'utf8') };
}

/**
 * The model as the DMN tests deploy it: unchanged, under their own decision keys
 * (`<id>_dmntest`), so a test deployment never becomes a version of `pa_prognose_2026` on the
 * shared local engine (Part 4 final review, I2).
 */
export async function testModel() {
  const { xml } = await model();
  return { name: `${TEST_ENTRY}.dmn`, xml: dmnTestkopie(xml) };
}

// Bram's lijfrente as he adds it on screen 2 (spec, Mock data, Bram; O4): self-declared,
// loonheffingskorting NEE, € 598,00 LH and € 162,48 Zvw withheld to 31 August. The resource
// gives a self-declared lijfrente `ingangsdatum` 2026-01-01, `einddatum` null and
// `bijzondereUitkeringen` 0 (plan, note from Task 11).
export const LIJFRENTE = 'b-9fwd';
export const lijfrente = () => ({
  bronId: LIJFRENTE,
  naam: 'Lijfrente — Verzekeraar Zekerheid',
  uitvoerder: 'Verzekeraar Zekerheid',
  type: 'LIJFRENTE',
  lhkStatus: 'NEE',
  ingangsdatum: '2026-01-01',
  einddatum: null,
  brutoGerealiseerd: 3350,
  brutoVerwacht: 1650,
  bijzondereUitkeringen: 0,
  ingehoudenLh: 598,
  ingehoudenZvw: 162.48,
});

/**
 * The decision inputs `{ persoon, bronnen, aanslag, context }` for a mock scenario.
 *
 * @param {string} scenario       a scenario of api/src/mock/scenarios.js
 * @param {object} opties
 * @param {boolean} opties.metLijfrente  Bram has added his lijfrente
 * @param {boolean} opties.compleet      the citizen confirmed the list is complete
 * @param {object} [opties.lijfrente]    fields of the lijfrente that differ from Bram's
 */
export async function invoer(scenario = 'bram', opties = {}) {
  return toInvoer(await verzamelGegevens(scenario, sandbox(opties)));
}

/** The citizen's sandbox for `verzamelGegevens`, with the options of `invoer`. */
export function sandbox({ metLijfrente = false, compleet = false, lijfrente: anders = {} } = {}) {
  return {
    lijfrentes: metLijfrente ? [{ ...lijfrente(), ...anders }] : [],
    compleetBevestigd: compleet,
    lhkAntwoorden: {},
  };
}

/** The entry decision's result context `Uitkomst` for the decision inputs (the test copy). */
export async function uitkomst(inv) {
  return (await evaluate(TEST_ENTRY, inv))[ENTRY];
}

export const metPersoon = (inv, wijziging) => ({
  ...inv,
  persoon: { ...inv.persoon, ...wijziging },
});
export const metContext = (inv, wijziging) => ({
  ...inv,
  context: { ...inv.context, ...wijziging },
});
export const metAanslag = (inv, wijziging) => ({
  ...inv,
  aanslag: { ...inv.aanslag, ...wijziging },
});

/** The inputs with one source changed, found by its bronId. */
export function metBron(inv, bronId, wijziging) {
  return {
    ...inv,
    bronnen: inv.bronnen.map((b) => (b.bronId === bronId ? { ...b, ...wijziging } : b)),
  };
}
