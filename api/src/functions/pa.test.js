import { afterEach, describe, expect, it, vi } from 'vitest';

import { paHandler } from './pa.js';

// A stand-in for the Azure HttpRequest: method, url, a Headers object and text().
const azureRequest = ({ method = 'GET', url, headers = {}, body }) => ({
  method,
  url,
  headers: new Headers(headers),
  text: async () => body ?? '',
});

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

  it('logs nothing about the request', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await paHandler(azureRequest({ url: `${BASE}/inkomsten?geheim=1` }));

    expect(JSON.stringify(log.mock.calls)).not.toContain('geheim');
    log.mockRestore();
  });
});
