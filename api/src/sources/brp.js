// Mock BRP: D02 birth date and D20 partner indication. No BSN, no address.
import { SCENARIOS } from '../mock/scenarios.js';

export const BRON_NAAM = 'BRP';

export async function haalBrp(scenario) {
  return structuredClone(SCENARIOS[scenario].brp);
}
