// The resource handlers, by contract operationId. The router reads this registry and needs no
// change when an operation is added.
//
// `createHandlers` takes what the handlers share, so a test gets a fresh sandbox and a stand-in
// for the rule engine. `handlers` is the one set the hosts use (core/router.js `handle`): one
// sandbox and one Operaton client per process. The Azure Functions entry and the Vite plugin
// (plan Task 13) import `handle` and so share them; they must pass the settings as `env`
// (`handle(request, process.env)` or the filtered settings), as the scenario header and the
// engine's address are read from it.
import { createOperatonClient, isLocal, operatonConfig } from '../operaton/client.js';
import { createRegelversies } from '../regels/regelversies.js';
import { createStore } from '../sandbox/store.js';
import { createFeedbackResource } from './feedback.js';
import { createInkomsten } from './inkomsten.js';
import { createLoonheffingskorting } from './loonheffingskorting.js';
import { createPrognoses } from './prognoses.js';
import { createRegelversiesResource } from './regelversies.js';
import { createSituatie } from './situatie.js';

function maakClient(env) {
  const cfg = operatonConfig(env);
  const regelversies = createRegelversies({ env, lokaal: isLocal(cfg.baseUrl) });
  return createOperatonClient(cfg, { regelversies });
}

/**
 * @param {object} [deps]
 * @param {ReturnType<typeof createStore>} [deps.store] the sandbox
 * @param {(env: object) => { evaluatePrognose: Function, regelversies: object }} [deps.operaton] the rule engine
 *   client for a request's settings. By default one client, made from the first request's
 *   settings and kept, with the one list of published versions.
 */
export function createHandlers({ store = createStore(), operaton } = {}) {
  let client;
  const clientVoor = operaton ?? ((env) => (client ??= maakClient(env)));
  const deps = { store, operaton: clientVoor };
  return {
    ...createSituatie(deps),
    ...createInkomsten(deps),
    ...createLoonheffingskorting(deps),
    ...createPrognoses(deps),
    ...createRegelversiesResource(deps),
    ...createFeedbackResource(),
  };
}

export const handlers = createHandlers();
