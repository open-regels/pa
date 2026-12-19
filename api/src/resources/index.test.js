// The wiring of the handlers the hosts use: which version list goes with which engine.
import { afterEach, expect, it, vi } from 'vitest';

import { ENV, SESSIE } from '../../test/api.js';
import { fixtureUitkomst } from '../../test/uitkomst.js';
import { createHandler, routesFromContract } from '../core/router.js';
import { createHandlers } from './index.js';

const DIENST = 'https://regels.overheid.nl/services/pa-prognose-2026';
const SPARQL = 'https://triplydb.example/sparql';
const ENGINE = 'https://operaton.example/engine-rest';

const json = (body) => new Response(JSON.stringify(body));

/** TriplyDB and a public engine in one: the published current version is 2026.1. */
const buitenwereld = () =>
  vi.fn(async (url) => {
    if (url === SPARQL) {
      const rij = {
        current: `${DIENST}/versions/2026.1`,
        version: `${DIENST}/versions/2026.1`,
        number: '2026.1',
        deploymentId: 'd-1',
        decisionKey: 'pa_prognose_2026',
        issued: '2026-12-19',
        status: 'http://purl.org/adms/status/UnderDevelopment',
      };
      const binding = Object.fromEntries(Object.entries(rij).map(([k, value]) => [k, { value }]));
      return json({ results: { bindings: [binding] } });
    }
    if (url.endsWith('/evaluate'))
      return json([{ resultaat: { value: fixtureUitkomst('lhk-een') } }]);
    return json([{ id: 'def-1', key: 'pa_prognose_2026', version: 3, versionTag: '2026.1' }]);
  });

const haalPrognose = (handle, env) =>
  handle(
    {
      method: 'GET',
      path: '/api/v1/prognoses/2026',
      headers: { 'X-PA-Scenario': 'lhk-een', 'X-PA-Sessie': SESSIE },
      query: {},
    },
    env
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('calculates on a public engine with the version that is published as current', async () => {
  const fetch = buitenwereld();
  vi.stubGlobal('fetch', fetch);
  const handle = createHandler(routesFromContract(createHandlers()));
  const env = { ...ENV, OPERATON_BASE_URL: ENGINE, REGELVERSIES_SPARQL_URL: SPARQL };

  const response = await haalPrognose(handle, env);
  await haalPrognose(handle, env);

  expect(response.status).toBe(200);
  expect(response.body.spoor.regelversie).toMatchObject({ nummer: '2026.1', fictief: true });
  const urls = fetch.mock.calls.map(([url]) => url);
  expect(urls[1]).toBe(`${ENGINE}/decision-definition?deploymentId=d-1&key=pa_prognose_2026`);
  // One list per process: the second forecast did not read it again.
  expect(urls.filter((url) => url === SPARQL)).toHaveLength(1);
});

it('gives no forecast on a public engine without an address for the published versions', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const fetch = buitenwereld();
  vi.stubGlobal('fetch', fetch);
  const handle = createHandler(routesFromContract(createHandlers()));

  const response = await haalPrognose(handle, { ...ENV, OPERATON_BASE_URL: ENGINE });

  expect(response.status).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
});
