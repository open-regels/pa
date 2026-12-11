// The guard of `npm run deploy:dmn:test` (test/dmn/wegwerp.js), without an engine: fetch is a
// stub, so no request leaves the process.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { controleerWegwerpEngine } from './dmn/wegwerp.js';

const NAMEN = ['PA_THROWAWAY_ENGINE', 'OPERATON_BASE_URL', 'OPERATON_USER', 'OPERATON_PASSWORD'];
const origineel = Object.fromEntries(NAMEN.map((naam) => [naam, process.env[naam]]));
const CI_ENGINE = 'http://localhost:8080/engine-rest';

const lijst = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  for (const naam of NAMEN) delete process.env[naam];
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const naam of NAMEN) {
    if (origineel[naam] === undefined) delete process.env[naam];
    else process.env[naam] = origineel[naam];
  }
});

test('refuses without PA_THROWAWAY_ENGINE=1, without a request', async () => {
  process.env.OPERATON_BASE_URL = CI_ENGINE;
  for (const waarde of [undefined, '', '0', 'true']) {
    if (waarde === undefined) delete process.env.PA_THROWAWAY_ENGINE;
    else process.env.PA_THROWAWAY_ENGINE = waarde;
    await expect(controleerWegwerpEngine()).rejects.toThrow(/PA_THROWAWAY_ENGINE=1/);
  }
  expect(fetch).not.toHaveBeenCalled();
});

test('refuses without an explicit OPERATON_BASE_URL: no default engine', async () => {
  process.env.PA_THROWAWAY_ENGINE = '1';
  await expect(controleerWegwerpEngine()).rejects.toThrow(/OPERATON_BASE_URL/);
  process.env.OPERATON_BASE_URL = '';
  await expect(controleerWegwerpEngine()).rejects.toThrow(/OPERATON_BASE_URL/);
  expect(fetch).not.toHaveBeenCalled();
});

test.each([
  'https://operaton.open-regels.nl/engine-rest',
  'http://localhost.evil.com:8080/engine-rest',
  'http://127.0.0.1@evil.example/engine-rest',
])('refuses the engine at %s, without a request', async (url) => {
  process.env.PA_THROWAWAY_ENGINE = '1';
  process.env.OPERATON_BASE_URL = url;
  await expect(controleerWegwerpEngine()).rejects.toThrow(/local engine/);
  expect(fetch).not.toHaveBeenCalled();
});

test.each([[[{ name: 'pa-dmn' }]], [[{ name: 'invoice' }, { name: 'pa-dmn' }]]])(
  'refuses an engine that holds the PA deployment pa-dmn: %j',
  async (deployments) => {
    process.env.PA_THROWAWAY_ENGINE = '1';
    process.env.OPERATON_BASE_URL = CI_ENGINE;
    fetch.mockImplementation(async () => lijst(deployments));
    await expect(controleerWegwerpEngine()).rejects.toThrow(
      /holds the PA's deployment pa-dmn, so it is not a throwaway engine/
    );
  }
);

test('refuses when the deployments cannot be read', async () => {
  process.env.PA_THROWAWAY_ENGINE = '1';
  process.env.OPERATON_BASE_URL = CI_ENGINE;
  fetch.mockImplementation(async () => lijst({ type: 'AuthenticationException' }, 401));
  await expect(controleerWegwerpEngine()).rejects.toThrow(/failed \(401\)/);
  fetch.mockImplementation(async () => lijst({ not: 'a list' }));
  await expect(controleerWegwerpEngine()).rejects.toThrow(/not a list/);
});

test.each([
  [[]],
  [[{ name: 'pa-dmn-test-prognose' }, { name: 'pa-dmn-test-replay' }]],
  [[{ name: 'invoice' }, { name: null }, { name: 'pa-dmn-other' }]],
])(
  'accepts an engine without pa-dmn: fresh, with test deployments or with examples: %j',
  async (deployments) => {
    process.env.PA_THROWAWAY_ENGINE = '1';
    process.env.OPERATON_BASE_URL = `${CI_ENGINE}/`;
    fetch.mockImplementation(async () => lijst(deployments));
    await expect(controleerWegwerpEngine()).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${CI_ENGINE}/deployment?name=pa-dmn`);
    expect(init.method ?? 'GET').toBe('GET');
    expect(init.redirect).toBe('error');
  }
);
