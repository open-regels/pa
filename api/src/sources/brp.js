// Mock BRP: D02 birth date. No BSN, no address. The fiscal partner (D20) comes from the
// Belastingdienst (spec screen 1b).
import { SCENARIOS } from '../mock/scenarios.js';

export const BRON_NAAM = 'BRP';

export async function haalBrp(scenario) {
  return structuredClone(SCENARIOS[scenario].brp);
}
