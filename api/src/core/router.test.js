import { afterEach, describe, expect, it, vi } from 'vitest';

import { examplesFor, expectValidResponse } from '../../test/contract.js';
import { API_VERSION, contract } from './contract.js';
import { ProblemError } from './http.js';
import { createHandler, handle } from './router.js';

const get = (path, headers = {}) => handle({ method: 'GET', path, headers, body: undefined });
const request = (method, path, body, headers = {}) => ({ method, path, headers, body });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('handle', () => {
  it('answers an unknown path with the contract 404 problem', async () => {
    const response = await get('/api/v1/bestaat-niet');

    expect(response.status).toBe(404);
    expect(response.headers['Content-Type']).toBe('application/problem+json');
    expect(response.body).toEqual(examplesFor('getPrognose', 404).instantie);
    expect(response.body.burgerActie).toEqual(expect.any(String));
    expectValidResponse('getPrognose', response);
  });

  it('answers a path outside /api/v1 with 404', async () => {
    expect((await get('/situatie')).status).toBe(404);
  });

  it('refuses a language other than Dutch with the contract 406 problem', async () => {
    const response = await get('/api/v1/situatie', { 'Accept-Language': 'en' });

    expect(response.status).toBe(406);
    expect(response.headers['Content-Type']).toBe('application/problem+json');
    expect(response.body).toEqual(examplesFor('getSituatie', 406).taal);
    expectValidResponse('getSituatie', response);
  });

  it('answers 406 before 404 for an unknown path', async () => {
    expect((await get('/api/v1/bestaat-niet', { 'Accept-Language': 'en' })).status).toBe(406);
  });

  it.each([
    ['a browser that prefers Dutch', 'nl-NL,nl;q=0.9,en-US;q=0.8,en;q=0.7'],
    ['a browser that accepts Dutch second', 'en-US,en;q=0.9,nl;q=0.8'],
    ['a regional Dutch tag', 'nl-BE'],
    ['any language', '*'],
    ['upper case and spaces', ' NL-nl ; q=0.5 , en'],
    ['any language with a lower weight', '*;q=0.5'],
    ['a header of empty items only', ' , '],
    ['no header', undefined],
  ])('accepts %s', async (_, value) => {
    const headers = value === undefined ? {} : { 'accept-language': value };
    const response = await get('/api/v1/bestaat-niet', headers);

    expect(response.status).toBe(404);
  });

  it.each([
    ['only other languages', 'en-US,en;q=0.9,de;q=0.8'],
    ['Dutch refused with q=0', 'nl;q=0,en'],
    ['a wildcard refused with q=0', '*;q=0'],
    ['a tag that only starts with nl', 'nld'],
    ['Dutch refused explicitly before a wildcard', 'nl;q=0, *'],
    ['regional Dutch refused explicitly before a wildcard', 'nl-NL;q=0, *'],
  ])('refuses %s with 406', async (_, value) => {
    const response = await get('/api/v1/bestaat-niet', { 'Accept-Language': value });

    expect(response.status).toBe(406);
  });

  it.each([
    ['a success', '/api/v1/openapi.json', {}],
    ['a 404', '/api/v1/bestaat-niet', {}],
    ['a 406', '/api/v1/situatie', { 'Accept-Language': 'en' }],
  ])('sets Content-Language and API-Version on %s', async (_, path, headers) => {
    const response = await get(path, headers);

    expect(response.headers['Content-Language']).toBe('nl');
    expect(response.headers['API-Version']).toBe(API_VERSION);
    expect(response.headers['API-Version']).toBe('1.0.0');
  });

  it('serves the contract at /api/v1/openapi.json, in any language', async () => {
    const response = await get('/api/v1/openapi.json', { 'Accept-Language': 'en-US,en;q=0.9' });

    expect(response.status).toBe(200);
    expect(response.headers['Content-Type']).toBe('application/json');
    expect(response.headers['access-control-allow-origin']).toBe('*');
    expect(response.body).toEqual(contract);
    expect(response.body.info.title).toBe('PA API');
    expectValidResponse('getOpenapi', response);
  });

  it('answers a malformed percent-encoding in a path with 404, without logging', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await get('/api/v1/prognoses/%E0');

    expect(response.status).toBe(404);
    expect(response.headers['Content-Type']).toBe('application/problem+json');
    expect(log).not.toHaveBeenCalled();
  });

  it('answers a known path with an undeclared method with the contract 404', async () => {
    const response = await handle(request('DELETE', '/api/v1/openapi.json'));

    expect(response.status).toBe(404);
    expect(response.body).toEqual(examplesFor('getPrognose', 404).instantie);
    expect(response.headers.Allow).toBeUndefined();
  });

  it('answers a trailing slash with 404', async () => {
    expect((await get('/api/v1/openapi.json/')).status).toBe(404);
  });

  it('treats a malformed q-value as refusing Dutch', async () => {
    expect((await get('/api/v1/bestaat-niet', { 'Accept-Language': 'nl;q=abc' })).status).toBe(406);
  });
});

describe('createHandler', () => {
  it('passes path parameters, query, the request and the operation to the handler', async () => {
    const handler = vi.fn(async () => ({ status: 200, body: { ok: true } }));
    const handleTable = createHandler([
      { method: 'GET', pattern: '/loonheffingskorting/{bronId}', operationId: 'x', handler },
    ]);

    const response = await handleTable({
      ...request('GET', '/api/v1/loonheffingskorting/b-7m2x'),
      query: { a: '1' },
    });

    expect(response.status).toBe(200);
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { bronId: 'b-7m2x' },
        operationId: 'x',
        query: { a: '1' },
      }),
      {}
    );
  });

  it('matches the method as well as the path', async () => {
    const handleTable = createHandler([
      {
        method: 'GET',
        pattern: '/situatie',
        operationId: 'getSituatie',
        handler: async () => ({}),
      },
    ]);

    expect((await handleTable(request('POST', '/api/v1/situatie'))).status).toBe(404);
    expect((await handleTable(request('POST', '/api/v1/anders'))).status).toBe(404);
  });

  it('passes env to the handler', async () => {
    const handler = vi.fn(async () => ({ status: 200, body: {} }));
    const handleTable = createHandler([
      { method: 'GET', pattern: '/situatie', operationId: 'getSituatie', handler },
    ]);
    const env = { PA_SCENARIOS: 'on' };

    await handleTable(request('GET', '/api/v1/situatie'), env);

    expect(handler).toHaveBeenCalledWith(expect.anything(), env);
  });

  it('adds the standard headers and a content type to a bare handler response', async () => {
    const handleTable = createHandler([
      {
        method: 'GET',
        pattern: '/situatie',
        operationId: 'getSituatie',
        handler: async () => ({ status: 200, body: { a: 1 }, headers: { 'X-Extra': 'x' } }),
      },
      {
        method: 'GET',
        pattern: '/inkomsten',
        operationId: 'listInkomsten',
        handler: async () => ({ status: 200, body: {} }),
      },
    ]);

    const response = await handleTable(request('GET', '/api/v1/situatie'));
    expect(response.headers).toMatchObject({
      'Content-Language': 'nl',
      'API-Version': API_VERSION,
      'Content-Type': 'application/json',
      'X-Extra': 'x',
    });
    const bare = await handleTable(request('GET', '/api/v1/inkomsten'));
    expect(bare.headers['Content-Language']).toBe('nl');
    expect(bare.headers['API-Version']).toBe(API_VERSION);
  });

  it('turns a ProblemError into its problem response', async () => {
    const handleTable = createHandler([
      {
        method: 'GET',
        pattern: '/prognoses/{belastingjaar}',
        operationId: 'getPrognose',
        handler: async () => {
          throw new ProblemError(404, 'Niet gevonden', undefined, 'Ga terug.', undefined);
        },
      },
    ]);

    const response = await handleTable(request('GET', '/api/v1/prognoses/2025'));

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ title: 'Niet gevonden', burgerActie: 'Ga terug.' });
  });

  it('turns any other error into the contract 500 problem and logs only its name', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handleTable = createHandler([
      {
        method: 'POST',
        pattern: '/inkomsten',
        operationId: 'addInkomsten',
        handler: async () => {
          throw new Error('fetch failed for https://bron.example/b-7m2x');
        },
      },
    ]);

    const response = await handleTable(request('POST', '/api/v1/inkomsten', { geheim: 'x' }));

    expect(response.status).toBe(500);
    expect(response.body).toEqual(examplesFor('getOpenapi', 500).fout);
    expect(response.headers['Content-Language']).toBe('nl');
    expect(response.headers['API-Version']).toBe(API_VERSION);
    expect(response.headers['Content-Type']).toBe('application/problem+json');
    expectValidResponse('getOpenapi', response);
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('Error');
    expect(logged).not.toContain('https://');
    expect(logged).not.toContain('b-7m2x');
    expect(logged).not.toContain('geheim');
  });
});
