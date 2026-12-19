import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { deploy, evaluate, readFixture } from './engine.js';

const original = process.env.OPERATON_BASE_URL;

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (original === undefined) delete process.env.OPERATON_BASE_URL;
  else process.env.OPERATON_BASE_URL = original;
});

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test.each([
  'http://localhost.evil.com:8081/engine-rest',
  'http://127.0.0.1@evil.example/engine-rest',
])('deploy and evaluate refuse %s without making a request', async (url) => {
  process.env.OPERATON_BASE_URL = url;
  await expect(deploy('x', [{ name: 'x.dmn', xml: '<x/>' }])).rejects.toThrow(/local engine/);
  await expect(evaluate('x', {})).rejects.toThrow(/local engine/);
  expect(fetch).not.toHaveBeenCalled();
});

test.each([[[]], [[{ a: { value: 1 } }, { a: { value: 2 } }]]])(
  'evaluate throws unless there is exactly one result',
  async (results) => {
    fetch.mockResolvedValue(jsonResponse(results));
    await expect(evaluate('x', {})).rejects.toThrow(/expected 1/);
  }
);

test('error messages carry the status and the engine error only, not request data', async () => {
  fetch.mockResolvedValue(
    jsonResponse({ type: 'RestException', message: 'Decision not found', echo: 'GEHEIM' }, 404)
  );
  const error = await evaluate('x', { geheim: 'GEHEIM' }).catch((e) => e);
  expect(error.message).toBe('Evaluation of x failed (404 RestException: Decision not found)');
  expect(error.message).not.toMatch(/GEHEIM|demo/);
});

test('requests have a timeout and refuse redirects', async () => {
  fetch.mockResolvedValue(jsonResponse([{ a: { value: 1 } }]));
  // No model was deployed for x, so the comparison with edge-rule-engine refuses it afterwards.
  await evaluate('x', {}).catch(() => {});
  const options = fetch.mock.calls[0][1];
  expect(options.redirect).toBe('error');
  expect(options.signal).toBeInstanceOf(AbortSignal);
});

test('a null field in a list element reaches the engine as null and comes back as null', async () => {
  vi.unstubAllGlobals();
  await deploy('spike-null', [
    { name: 'spike-null.dmn', xml: await readFixture('spike-null.dmn') },
  ]);
  const uit = await evaluate('spikenull', {
    bronnen: [
      { bruto: 1, ontbreekt: 5 },
      { bruto: 2, ontbreekt: null },
    ],
  });
  expect(uit.resultaat).toEqual({ ontbreekt: null, aanwezig: 2 });
});
