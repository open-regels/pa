// DMN inputs for the DMN tests, built by the API's own code from the API's own mock: the
// scenario's sources gathered by `verzamelGegevens`, turned into the decision inputs by
// `toInvoer` (the plain values `toVariables` sends; engine.js `evaluate` wraps each context or
// list as a Json variable, the same format). So a DMN test sees exactly what the API sends.
import { readFile } from 'node:fs/promises';

import { toInvoer } from '../../src/operaton/invoer.js';
import { verzamelGegevens } from '../../src/sources/gegevens.js';

const MODEL = new URL('../../../dmn/pa_prognose_2026.dmn', import.meta.url);

/** The model file as deployed: `dmn/pa_prognose_2026.dmn`. */
export async function model() {
  return { name: 'pa_prognose_2026.dmn', xml: await readFile(MODEL, 'utf8') };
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
 */
export async function invoer(scenario = 'bram', { metLijfrente = false, compleet = false } = {}) {
  const sandbox = {
    lijfrentes: metLijfrente ? [lijfrente()] : [],
    compleetBevestigd: compleet,
    lhkAntwoorden: {},
  };
  return toInvoer(await verzamelGegevens(scenario, sandbox));
}
