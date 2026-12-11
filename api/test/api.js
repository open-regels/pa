// Test helper for the resources: the API's own request handling with a fresh sandbox and the
// real Operaton client on a stand-in engine (a fake fetch), so the client's checks of the
// decision's answer apply, no test reaches a real Operaton and no test sees another's sandbox.
import { vi } from 'vitest';

import { createHandler, routesFromContract } from '../src/core/router.js';
import { createOperatonClient, OperatonError } from '../src/operaton/client.js';
import { createHandlers } from '../src/resources/index.js';
import { createStore } from '../src/sandbox/store.js';
import { expectValidResponse, operations } from './contract.js';
import { voorbeeldUitkomst } from './uitkomst.js';

export const REGELVERSIE = {
  versie: 1,
  definitieId: 'pa_prognose_2026:1:4c2e9a71-8b3d-11f1-9a5e-0242ac120002',
};

// Scenario headers are honoured only with PA_SCENARIOS=on.
export const ENV = { PA_SCENARIOS: 'on' };

// The operation a method and path belong to, from the contract, so every response the helper
// gets is checked against it.
const ROUTES = operations().map(({ method, path, operation }) => ({
  method: method.toUpperCase(),
  regex: new RegExp(`^${path.replace(/\{\w+\}/g, '[^/]+')}$`),
  operationId: operation.operationId,
}));
const operationVan = (method, path) =>
  ROUTES.find((r) => r.method === method && r.regex.test(path))?.operationId;

export const SESSIE = '3f2b8c1e-5d4a-4b7e-9c2f-0a1b2c3d4e5f';

/** An engine that cannot be reached, as the Operaton client reports it. */
export const onbereikbaar = () =>
  new OperatonError('Evaluation of pa_prognose_2026: the engine could not be reached (TypeError)');

const ENGINE = 'http://localhost:8081/engine-rest';
const antwoord = (body) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

// An engine that knows one version of the decision and answers every evaluation with the
// result of `uitkomst`, in Operaton's REST shape. With `netwerkfout` it cannot be reached.
function nepEngine(uitkomst, netwerkfout) {
  return async (url, init) => {
    if (netwerkfout) throw new TypeError('fetch failed');
    if (url === `${ENGINE}/decision-definition/key/pa_prognose_2026`) {
      return antwoord({ id: REGELVERSIE.definitieId, version: REGELVERSIE.versie });
    }
    const { variables } = JSON.parse(init.body);
    return antwoord([{ resultaat: { type: null, value: uitkomst(variables), valueInfo: null } }]);
  };
}

/**
 * @param {object} [opties]
 * @param {(variables: object) => object} [opties.uitkomst] the decision's result for a call
 * @param {boolean} [opties.netwerkfout] the engine cannot be reached (a failing fetch)
 * @param {Error} [opties.fout] thrown by the client instead, as it is
 */
export function maakApi({ uitkomst = () => voorbeeldUitkomst(), netwerkfout = false, fout } = {}) {
  const store = createStore();
  const echt = createOperatonClient({ baseUrl: ENGINE, fetch: nepEngine(uitkomst, netwerkfout) });
  const client = {
    evaluatePrognose: vi.fn(async (variables) => {
      if (fout) throw fout;
      return echt.evaluatePrognose(variables);
    }),
  };
  const operaton = vi.fn(() => client);
  const handle = createHandler(routesFromContract(createHandlers({ store, operaton })));

  // Every response is checked against the contract, set-up calls included.
  // `query` is the parsed query string, as the hosts pass it (router: `request.query`).
  const verzoek = async (method, path, { scenario = 'bram', body, headers = {}, query } = {}) => {
    const response = await handle(
      {
        method,
        path: `/api/v1${path}`,
        headers: { 'X-PA-Scenario': scenario, 'X-PA-Sessie': SESSIE, ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        query: query ?? {},
      },
      ENV
    );
    const operationId = operationVan(method, path);
    if (operationId) expectValidResponse(operationId, response);
    return response;
  };

  return { handle, verzoek, store, client, operaton };
}

/** The lijfrente Bram enters in the walkthrough (contract, addInkomsten request example). */
export const WALKTHROUGH = {
  naam: 'Verzekeraar Zekerheid',
  brutoJaar: '5000',
  alOntvangen: '3350',
  ingehoudenLh: '598',
  ingehoudenZvw: '162,48',
  lhkStatus: 'NEE',
};
