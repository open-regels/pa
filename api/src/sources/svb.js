// Mock SVB: D04 AOW start date and D21 the single-person AOW norm.
import { SCENARIOS } from '../mock/scenarios.js';

export const BRON_NAAM = 'SVB';

export async function haalSvb(scenario) {
  return structuredClone(SCENARIOS[scenario].svb);
}
