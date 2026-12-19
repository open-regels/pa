import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createApiMiddleware, devApiEnv, paApiPlugin } from './paApiPlugin.js';

const fakeResponse = () => {
  const res = { statusCode: 0, headers: {}, body: undefined };
  res.setHeader = (name, value) => (res.headers[name] = value);
  res.end = (body) => (res.body = body);
  return res;
};

const fakeRequest = ({ method = 'GET', originalUrl, body }) =>
  Object.assign(Readable.from(body === undefined ? [] : [body]), {
    method,
    originalUrl,
    url: originalUrl.replace(/^\/api/, ''),
    headers: { 'accept-language': 'nl' },
  });

describe('devApiEnv', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('turns the scenarios on and sets no Operaton address or login', () => {
    const env = devApiEnv('test', '/nonexistent');

    expect(env.PA_SCENARIOS).toBe('on');
    expect(env.OPERATON_BASE_URL).toBeUndefined();
    expect(env.OPERATON_USER).toBeUndefined();
    expect(env.OPERATON_PASSWORD).toBeUndefined();
  });

  it('passes OPERATON_, REGELVERSIES_, PA_ and LDE_ settings from a .env file, and nothing else', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pa-env-'));
    try {
      writeFileSync(
        join(dir, '.env'),
        [
          'OPERATON_BASE_URL=https://operaton.example/engine-rest',
          'REGELVERSIES_SPARQL_URL=https://triply.example/sparql',
          'PA_SCENARIOS=off',
          'LDE_URL=http://localhost:3001',
          'GITHUB_TOKEN=token',
          'VITE_SOMETHING=x',
          '',
        ].join('\n')
      );

      const env = devApiEnv('test', dir);

      expect(env.OPERATON_BASE_URL).toBe('https://operaton.example/engine-rest');
      expect(env.REGELVERSIES_SPARQL_URL).toBe('https://triply.example/sparql');
      expect(env.PA_SCENARIOS).toBe('off');
      expect(env.LDE_URL).toBe('http://localhost:3001');
      expect(env.GITHUB_TOKEN).toBeUndefined();
      expect(env.VITE_SOMETHING).toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each(['development', 'scenarios'])('defaults the feedback settings in mode %s', (mode) => {
    const env = devApiEnv(mode, '/nonexistent');

    expect(env.PA_OMGEVING).toBe('lokaal');
    expect(env.ALTCHA_HMAC_KEY).toBe('pa-ontwikkelsleutel');
    expect(Object.keys(env).filter((sleutel) => sleutel.startsWith('GITLAB_'))).toEqual([]);
  });

  it.each(['production', 'test'])('does not default the feedback settings in mode %s', (mode) => {
    const env = devApiEnv(mode, '/nonexistent');

    expect(env.PA_OMGEVING).toBeUndefined();
    expect(env.ALTCHA_HMAC_KEY).toBeUndefined();
  });

  it('lets a .env file override the feedback defaults and read ALTCHA_ and GITLAB_', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pa-env-'));
    try {
      writeFileSync(
        join(dir, '.env'),
        'PA_OMGEVING=acc\nALTCHA_HMAC_KEY=geheim\nGITLAB_TOKEN=token\n'
      );

      const env = devApiEnv('development', dir);

      expect(env.PA_OMGEVING).toBe('acc');
      expect(env.ALTCHA_HMAC_KEY).toBe('geheim');
      expect(env.GITLAB_TOKEN).toBe('token');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // .env.local holds the owner's GitLab token, and Vite reads it in every mode: the
  // walkthroughs (scenarios mode) and a production preview must never post to GitLab.
  it.each([
    ['scenarios', false],
    ['production', false],
    ['development', true],
  ])('reads GITLAB_ settings from a .env file in mode %s: %s', (mode, gelezen) => {
    const dir = mkdtempSync(join(tmpdir(), 'pa-env-'));
    try {
      writeFileSync(join(dir, '.env'), 'GITLAB_TOKEN=token\nGITLAB_PROJECT_PATH=showcases/pa\n');

      const env = devApiEnv(mode, dir);
      const gitlab = Object.keys(env)
        .filter((sleutel) => sleutel.startsWith('GITLAB_'))
        .sort();

      expect(gitlab).toEqual(gelezen ? ['GITLAB_PROJECT_PATH', 'GITLAB_TOKEN'] : []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('createApiMiddleware', () => {
  it('passes path, headers, body and the dev settings to the core', async () => {
    const handle = vi.fn(async () => ({
      status: 201,
      headers: { 'Content-Type': 'application/json' },
      body: { ok: true },
    }));
    const env = { PA_SCENARIOS: 'on' };
    const res = fakeResponse();

    await createApiMiddleware(handle, env)(
      fakeRequest({ method: 'POST', originalUrl: '/api/v1/inkomsten?debug=1', body: '{"a":1}' }),
      res
    );

    expect(handle).toHaveBeenCalledWith(
      {
        method: 'POST',
        path: '/api/v1/inkomsten',
        headers: { 'accept-language': 'nl' },
        body: '{"a":1}',
        query: { debug: '1' },
      },
      env
    );
    expect(res.statusCode).toBe(201);
    expect(res.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(res.body)).toEqual({ ok: true });
  });

  it('logs only the name of an error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handle = vi.fn(async () => {
      throw new TypeError('fetch failed for https://bron.example/Voorbeeldlaan');
    });
    const res = fakeResponse();

    await createApiMiddleware(handle, {})(fakeRequest({ originalUrl: '/api/v1/inkomsten' }), res);

    expect(res.statusCode).toBe(500);
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('TypeError');
    expect(logged).not.toContain('https://');
  });

  it('sends no body to the core for a GET', async () => {
    const handle = vi.fn(async () => ({ status: 200, headers: {}, body: {} }));

    await createApiMiddleware(handle, {})(
      fakeRequest({ originalUrl: '/api/v1/inkomsten' }),
      fakeResponse()
    );

    expect(handle.mock.calls[0][0].body).toBeUndefined();
  });
});

describe('paApiPlugin in vite preview', () => {
  it('serves the API on /api/ with the dev settings', async () => {
    const plugin = paApiPlugin();
    const use = vi.fn();
    plugin.configResolved({ root: process.cwd(), mode: 'test' });

    await plugin.configurePreviewServer({ middlewares: { use } });

    expect(use).toHaveBeenCalledWith('/api/', expect.any(Function));
    const middleware = use.mock.calls[0][1];
    const res = fakeResponse();
    await middleware(fakeRequest({ originalUrl: '/api/v1/openapi.json' }), res);

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).openapi).toBeDefined();
    // This test imports the whole API on a cold start (contract parsing included). Alone it
    // takes under a second; in a full parallel run it can take over the default 5 s.
  }, 20_000);

  it('serves the scenario header, as PA_SCENARIOS is on in development', async () => {
    const plugin = paApiPlugin();
    const use = vi.fn();
    plugin.configResolved({ root: process.cwd(), mode: 'test' });
    await plugin.configurePreviewServer({ middlewares: { use } });
    const middleware = use.mock.calls[0][1];

    const lijst = async (scenario) => {
      const res = fakeResponse();
      const req = fakeRequest({ originalUrl: '/api/v1/inkomsten' });
      req.headers['x-pa-scenario'] = scenario;
      await middleware(req, res);
      return res.body;
    };

    expect(await lijst('lh-ontbreekt')).not.toBe(await lijst('bram'));
  }, 20_000);

  // Through the real API. Each request has a sandbox of its own.
  const viaPreview = async ({ method = 'GET', originalUrl, body, headers = {} }) => {
    const plugin = paApiPlugin();
    const use = vi.fn();
    plugin.configResolved({ root: process.cwd(), mode: 'test' });
    await plugin.configurePreviewServer({ middlewares: { use } });
    const middleware = use.mock.calls[0][1];
    const req = fakeRequest({ method, originalUrl, body });
    Object.assign(req.headers, { 'x-pa-sessie': crypto.randomUUID() }, headers);
    const res = fakeResponse();
    await middleware(req, res);
    return res;
  };

  it('passes the query string on: an instantie that is not a source of this tab is a 404', async () => {
    // The 404 comes before the rule engine is called, so no engine is needed.
    const res = await viaPreview({ originalUrl: '/api/v1/prognoses/2026?instantie=b-nope' });

    expect(res.statusCode).toBe(404);
    expect(JSON.parse(res.body).title).toBe('Niet gevonden');
  }, 20_000);

  it('passes a PUT and its body through', async () => {
    const res = await viaPreview({
      method: 'PUT',
      originalUrl: '/api/v1/loonheffingskorting/b-7m2x',
      body: JSON.stringify({ status: 'NEE' }),
      headers: { 'content-type': 'application/json' },
    });

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toMatchObject({ bronId: 'b-7m2x', status: 'NEE' });
  }, 20_000);

  it('answers a body that is not JSON with the contract’s 400, as problem+json', async () => {
    const res = await viaPreview({
      method: 'POST',
      originalUrl: '/api/v1/inkomsten',
      body: 'geen json',
      headers: { 'content-type': 'application/json' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.headers['Content-Type']).toBe('application/problem+json');
    expect(JSON.parse(res.body)).toMatchObject({ status: 400, burgerActie: expect.any(String) });
  }, 20_000);
});
