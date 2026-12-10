// Which simulated citizen a request is for. The X-PA-Scenario header is honoured only
// when PA_SCENARIOS=on, which is set on acc, previews and locally, never on the stable
// release. The scenario names and the default come from the contract's parameter.
import { contract } from './contract.js';
import { getHeader } from './http.js';

const parameter = contract.components.parameters.Scenario;
const SCENARIOS = parameter.schema.enum;

export const DEFAULT_SCENARIO = parameter.schema.default;

export function resolveScenario(headers, env) {
  if (env?.PA_SCENARIOS !== 'on') return DEFAULT_SCENARIO;
  const requested = getHeader(headers, 'X-PA-Scenario');
  return SCENARIOS.includes(requested) ? requested : DEFAULT_SCENARIO;
}
