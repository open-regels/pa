// Mock UWV Polisadministratie: the income relations (D05-D11, D13-D15) with the expected
// rest-of-year amounts and withholdings. Each record carries `inhoudingsplichtigeId` (D09),
// a fictional payer id that stays inside the API; it must never be put in a response.
import { SCENARIOS } from '../mock/scenarios.js';

export const BRON_NAAM = 'UWV Polisadministratie';

export async function haalPolis(scenario) {
  return structuredClone(SCENARIOS[scenario].polis);
}
