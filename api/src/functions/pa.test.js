import { afterEach, describe, expect, it, vi } from 'vitest';

import { paHandler } from './pa.js';

// A stand-in for the Azure HttpRequest: method, url, a Headers object, the query string as
// URLSearchParams (as Azure gives it) and text().
const azureRequest = ({ method = 'GET', url, headers = {}, body }) => ({
  method,
  url,
  headers: new Headers(headers),
  query: new URL(url).searchParams,
  text: async () => body ?? '',
});

// A sandbox of its own, so a change made here is not seen by another test.
const eigenSessie = () => ({ 'X-PA-Sessie': crypto.randomUUID() });

const BASE = 'https://acc.pa.open-regels.nl/api/v1';

describe('paHandler', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('serves a GET through the core and returns JSON text with its headers', async () => {
    const response = await paHandler(azureRequest({ url: `${BASE}/openapi.json?x=1` }));

    expect(response.status).toBe(200);
    expect(response.headers['Content-Language']).toBe('nl');
    expect(JSON.parse(response.body).openapi).toBeDefined();
  });

  it('passes the request headers on', async () => {
    const response = await paHandler(
      azureRequest({ url: `${BASE}/inkomsten`, headers: { 'Accept-Language': 'en' } })
    );

    expect(response.status).toBe(406);
  });

  it('passes a POST through and sends an empty body as undefined', async () => {
    const response = await paHandler(
      azureRequest({ method: 'post', url: `${BASE}/inkomsten/bevestiging` })
    );

    expect(response.status).toBe(204);
    expect(response.body).toBeUndefined();
  });

  it('passes the app settings on: the scenario header counts only with PA_SCENARIOS=on', async () => {
    const lijst = async (scenario) =>
      (
        await paHandler(
          azureRequest({ url: `${BASE}/inkomsten`, headers: { 'X-PA-Scenario': scenario } })
        )
      ).body;

    const zonder = await lijst('lh-ontbreekt');
    vi.stubEnv('PA_SCENARIOS', 'on');
    const met = await lijst('lh-ontbreekt');
    const standaard = await lijst('bram');

    expect(zonder).toBe(standaard);
    expect(met).not.toBe(standaard);
  });

  it('passes the query string on: an instantie that is not a source of this tab is a 404', async () => {
    // The 404 comes before the rule engine is called, so no engine is needed.
    const response = await paHandler(
      azureRequest({ url: `${BASE}/prognoses/2026?instantie=b-nope`, headers: eigenSessie() })
    );

    expect(response.status).toBe(404);
    expect(JSON.parse(response.body).title).toBe('Niet gevonden');
  });

  it('passes a PUT and its body through', async () => {
    const response = await paHandler(
      azureRequest({
        method: 'put',
        url: `${BASE}/loonheffingskorting/b-7m2x`,
        headers: { ...eigenSessie(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'NEE' }),
      })
    );

    expect(response.status).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({
      bronId: 'b-7m2x',
      status: 'NEE',
      herkomst: 'BURGER',
    });
  });

  it('answers a body that is not JSON with the contract’s 400', async () => {
    const response = await paHandler(
      azureRequest({
        method: 'POST',
        url: `${BASE}/inkomsten`,
        headers: { ...eigenSessie(), 'Content-Type': 'application/json' },
        body: 'geen json',
      })
    );

    expect(response.status).toBe(400);
    expect(response.headers['Content-Type']).toBe('application/problem+json');
    expect(JSON.parse(response.body)).toMatchObject({
      status: 400,
      burgerActie: expect.any(String),
    });
  });

  it('passes a problem+json response through unchanged', async () => {
    const { handle } = await import('../core/router.js');
    const url = `${BASE}/prognoses/1999`;

    const response = await paHandler(azureRequest({ url }));
    const core = await handle(
      { method: 'GET', path: new URL(url).pathname, headers: {}, query: {} },
      process.env
    );

    expect(response.status).toBe(core.status);
    expect(response.headers).toEqual(core.headers);
    expect(response.headers['Content-Type']).toBe('application/problem+json');
    expect(JSON.parse(response.body)).toEqual(core.body);
  });

  it('logs nothing about the request', async () => {
    const spies = ['log', 'warn', 'error'].map((methode) =>
      vi.spyOn(console, methode).mockImplementation(() => {})
    );
    await paHandler(azureRequest({ url: `${BASE}/inkomsten?geheim=1` }));
    await paHandler(azureRequest({ url: `${BASE}/prognoses/2026?instantie=b-geheim` }));

    for (const spy of spies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain('geheim');
      spy.mockRestore();
    }
  });
});
