// Test helper for the resources: the API's own request handling with a fresh sandbox and the
// real Operaton client on a stand-in engine (a fake fetch), so the client's checks of the
// decision's answer apply, no test reaches a real Operaton and no test sees another's sandbox.
import { vi } from 'vitest';

import { createHandler, routesFromContract } from '../src/core/router.js';
import { createOperatonClient, OperatonError } from '../src/operaton/client.js';
import { RegelversiesFout } from '../src/regels/publicatie.js';
import { createRegelversies } from '../src/regels/regelversies.js';
import { createHandlers } from '../src/resources/index.js';
import { createStore } from '../src/sandbox/store.js';
import { expectValidResponse, operations } from './contract.js';
import { voorbeeldUitkomst } from './uitkomst.js';

export const REGELVERSIE = {
  nummer: '2026.2',
  huidig: true,
  fictief: false,
  versie: 1,
  definitieId: 'pa_prognose_2026:1:4c2e9a71-8b3d-11f1-9a5e-0242ac120002',
};
/** The fictional earlier version, as the same engine has it. */
export const EERDERE_REGELVERSIE = {
  nummer: '2026.1',
  huidig: false,
  fictief: true,
  versie: 2,
  definitieId: 'pa_prognose_2026:2:7a51d0c3-8b3d-11f1-9a5e-0242ac120002',
};
const OP_DE_ENGINE = [REGELVERSIE, EERDERE_REGELVERSIE];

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

// An engine that knows both versions of the decision by their version tag, and answers every
// evaluation with the result of `uitkomst(variables, nummer)`, in Operaton's REST shape. With `netwerkfout` it cannot be reached.
function nepEngine(uitkomst, netwerkfout) {
  return async (url, init) => {
    if (netwerkfout) throw new TypeError('fetch failed');
    const { pathname, searchParams } = new URL(url);
    if (init.method === 'GET') {
      const gevonden = OP_DE_ENGINE.filter((v) => v.nummer === searchParams.get('versionTag'));
      return antwoord(
        gevonden.map(({ definitieId, versie, nummer }) => ({
          id: definitieId,
          key: 'pa_prognose_2026',
          version: versie,
          versionTag: nummer,
        }))
      );
    }
    const { nummer } = OP_DE_ENGINE.find(({ definitieId }) =>
      pathname.includes(encodeURIComponent(definitieId))
    );
    const { variables } = JSON.parse(init.body);
    const value = uitkomst(variables, nummer);
    return antwoord([{ resultaat: { type: null, value, valueInfo: null } }]);
  };
}

/**
 * @param {object} [opties]
 * @param {(variables: object, nummer: string) => object} [opties.uitkomst] the decision's result
 *   for a call, with the number of the version that is evaluated
 * @param {boolean} [opties.netwerkfout] the engine cannot be reached (a failing fetch)
 * @param {Error} [opties.fout] thrown by the client instead, as it is
 * @param {object} [opties.regelversies] the published versions; default the recorded list
 */
export function maakApi({
  uitkomst = () => voorbeeldUitkomst(),
  netwerkfout = false,
  fout,
  regelversies = createRegelversies({ env: {}, lokaal: true }),
} = {}) {
  const store = createStore();
  const echt = createOperatonClient(
    { baseUrl: ENGINE, fetch: nepEngine(uitkomst, netwerkfout) },
    { regelversies }
  );
  const client = {
    evaluatePrognose: vi.fn(async (variables, opties) => {
      if (fout) throw fout;
      return echt.evaluatePrognose(variables, opties);
    }),
    regelversies,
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

/** Published versions that cannot be read. */
export const onleesbareRegelversies = () => {
  const faal = async () => {
    throw new RegelversiesFout('Reading the published versions failed (500)');
  };
  return { lijst: faal, versie: faal };
};

/** The lijfrente Bram enters in the walkthrough (contract, addInkomsten request example). */
export const WALKTHROUGH = {
  naam: 'Verzekeraar Zekerheid',
  brutoJaar: '5000',
  alOntvangen: '3350',
  ingehoudenLh: '598',
  ingehoudenZvw: '162,48',
  lhkStatus: 'NEE',
};
