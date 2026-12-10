// Mock Belastingdienst: D03 fiscal residence, D20 fiscal partner and D17-D19 (delivered as
// 0). D16 is absent (the engine computes it) and D22 is none (the provisional assessment is 0).
import { SCENARIOS } from '../mock/scenarios.js';

export const BRON_NAAM = 'Belastingdienst';

export async function haalBelastingdienst(scenario) {
  const { fiscaleWoonplaats, fiscalePartner, aanslag } = SCENARIOS[scenario].belastingdienst;
  return structuredClone({ fiscaleWoonplaats, fiscalePartner, aanslag });
}
