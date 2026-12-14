import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { contractExample } from '../test/contractExamples';
import {
  ApiError,
  apiGet,
  apiPost,
  apiPostZonderAntwoord,
  apiPut,
  gekozenScenario,
  kiesScenario,
  nieuweSessie,
  SCENARIO_SLEUTEL,
  SESSIE_SLEUTEL,
  voorDeBurger,
} from './client';
import { ER_GING_IETS_MIS, LATER_OPNIEUW } from './teksten';

const Body = z.object({ ok: z.boolean() });

const antwoord = (status: number, body: unknown, contentType = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': contentType } });

const opgeslagen = new Map<string, string>();

beforeEach(() => {
  opgeslagen.clear();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => opgeslagen.get(key) ?? null,
    setItem: (key: string, waarde: string) => opgeslagen.set(key, waarde),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const fout = async (promise: Promise<unknown>): Promise<ApiError> => {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
};

const aanroep = (fetch: { mock: { calls: unknown[][] } }, i = 0) =>
  fetch.mock.calls[i] as [string, RequestInit];

const nooitAntwoord = () =>
  vi.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError'))
        );
      })
  );

describe('apiGet', () => {
  it('asks for Dutch and the default scenario under /api/v1', async () => {
    const fetch = vi.fn(() => Promise.resolve(antwoord(200, { ok: true })));
    vi.stubGlobal('fetch', fetch);

    await expect(apiGet('/inkomsten', Body)).resolves.toEqual({ ok: true });

    const [url, init] = aanroep(fetch);
    expect(url).toBe('/api/v1/inkomsten');
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({ 'Accept-Language': 'nl', 'X-PA-Scenario': 'bram' });
  });

  it('sends the scenario chosen in the shell', async () => {
    opgeslagen.set(SCENARIO_SLEUTEL, 'lh-ontbreekt');
    const fetch = vi.fn(() => Promise.resolve(antwoord(200, { ok: true })));
    vi.stubGlobal('fetch', fetch);

    await apiGet('/situatie', Body);

    expect(aanroep(fetch)[1].headers).toMatchObject({ 'X-PA-Scenario': 'lh-ontbreekt' });
  });

  it('turns a problem+json answer into an ApiError with its burgerActie', async () => {
    const probleem = contractExample('getPrognose', 503);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(antwoord(503, probleem, 'application/problem+json')))
    );

    const error = await fout(apiGet('/prognoses/2026', Body));

    expect(error).toMatchObject({
      status: 503,
      title: 'De berekening is nu niet beschikbaar',
      burgerActie: 'Probeer het over een paar minuten opnieuw.',
    });
    expect(error.fouten).toBeUndefined();
  });

  it('gives a general error when the refusal is not a problem', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('<html>', { status: 502 })))
    );

    const error = await fout(apiGet('/inkomsten', Body));

    expect(error).toMatchObject({
      status: 502,
      title: 'Er ging iets mis',
      burgerActie: 'Probeer het later opnieuw.',
    });
  });

  it('treats a body that does not match its schema as an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(antwoord(200, { ok: 'ja' })))
    );

    const error = await fout(apiGet('/inkomsten', Body));

    expect(error.title).toBe('Onverwacht antwoord');
    expect(error.burgerActie).toBe('Probeer het later opnieuw.');
  });

  it('tells the citizen to check the connection when the network fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    );

    const error = await fout(apiGet('/inkomsten', Body));

    expect(error.burgerActie).toBe('Controleer uw internetverbinding en probeer het opnieuw.');
  });

  it('gives up after 15 seconds', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', nooitAntwoord());

    const pending = fout(apiGet('/inkomsten', Body));
    await vi.advanceTimersByTimeAsync(15_000);
    const error = await pending;

    expect(error).toMatchObject({ status: 504, title: 'Geen antwoord' });
  });
});

describe('apiPost', () => {
  it('posts JSON and validates the answer', async () => {
    const fetch = vi.fn(() => Promise.resolve(antwoord(201, { ok: true })));
    vi.stubGlobal('fetch', fetch);

    await expect(apiPost('/inkomsten', { a: 1 }, Body)).resolves.toEqual({ ok: true });

    const [, init] = aanroep(fetch);
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' });
  });

  it('turns a refused form into an ApiError with a message per field', async () => {
    const probleem = contractExample('addInkomsten', 400) as {
      fouten: { veld: string; melding: string }[];
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(antwoord(400, probleem, 'application/problem+json')))
    );

    const error = await fout(apiPost('/inkomsten', {}, Body));

    expect(error.status).toBe(400);
    expect(error.fouten).toEqual(probleem.fouten);
    expect(error.fouten?.length).toBeGreaterThan(0);
  });

  // A fetch that never answers, and rejects only when its request is aborted.
  const antwoordtNooit = () =>
    vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError'))
          );
        })
    );

  it('gives up after 15 seconds by default', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', antwoordtNooit());

    const pending = fout(apiPost('/iets', {}, Body));
    await vi.advanceTimersByTimeAsync(15_000);

    expect((await pending).title).toBe('Geen antwoord');
  });

  it('waits as long as the call asks for', async () => {
    vi.useFakeTimers();
    const fetch = antwoordtNooit();
    vi.stubGlobal('fetch', fetch);

    const pending = fout(apiPost('/iets', {}, Body, 45_000));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(aanroep(fetch)[1].signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(30_000);

    expect((await pending).title).toBe('Geen antwoord');
  });
});

describe('apiPostZonderAntwoord', () => {
  it('posts without a body and accepts 204 No Content', async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetch);

    await expect(apiPostZonderAntwoord('/inkomsten/bevestiging')).resolves.toBeUndefined();

    const [url, init] = aanroep(fetch);
    expect(url).toBe('/api/v1/inkomsten/bevestiging');
    expect(init.method).toBe('POST');
    expect(init.body).toBeUndefined();
  });
});

describe('apiPut', () => {
  it('puts JSON and validates the answer', async () => {
    const fetch = vi.fn(() => Promise.resolve(antwoord(200, { ok: true })));
    vi.stubGlobal('fetch', fetch);

    await expect(apiPut('/loonheffingskorting/b-7m2x', { status: 'NEE' }, Body)).resolves.toEqual({
      ok: true,
    });

    const [, init] = aanroep(fetch);
    expect(init.method).toBe('PUT');
    expect(init.body).toBe('{"status":"NEE"}');
  });
});

describe('the sandbox session', () => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const sessieVan = (fetch: { mock: { calls: unknown[][] } }, i: number) =>
    (aanroep(fetch, i)[1].headers as Record<string, string>)['X-PA-Sessie'];

  it('sends one random id with every request, kept in sessionStorage', async () => {
    const fetch = vi.fn(() => Promise.resolve(antwoord(200, { ok: true })));
    vi.stubGlobal('fetch', fetch);

    await apiGet('/inkomsten', Body);
    await apiPost('/inkomsten', {}, Body);

    const id = sessieVan(fetch, 0);
    expect(id).toMatch(UUID);
    expect(sessieVan(fetch, 1)).toBe(id);
    expect(opgeslagen.get(SESSIE_SLEUTEL)).toBe(id);
    expect(SESSIE_SLEUTEL).toBe('pa-sessie');
  });

  it('starts a new session on request, and sends that from then on', async () => {
    const fetch = vi.fn(() => Promise.resolve(antwoord(200, { ok: true })));
    vi.stubGlobal('fetch', fetch);
    await apiGet('/inkomsten', Body);
    const oud = sessieVan(fetch, 0);

    const nieuw = nieuweSessie();
    await apiGet('/inkomsten', Body);

    expect(nieuw).toMatch(UUID);
    expect(nieuw).not.toBe(oud);
    expect(sessieVan(fetch, 1)).toBe(nieuw);
    expect(opgeslagen.get(SESSIE_SLEUTEL)).toBe(nieuw);
  });

  it('keeps one id for the page when storage is blocked', async () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    const fetch = vi.fn(() => Promise.resolve(antwoord(200, { ok: true })));
    vi.stubGlobal('fetch', fetch);

    await apiGet('/inkomsten', Body);
    await apiGet('/inkomsten', Body);

    expect(sessieVan(fetch, 0)).toMatch(UUID);
    expect(sessieVan(fetch, 1)).toBe(sessieVan(fetch, 0));
    expect(gekozenScenario()).toBe('bram');
  });

  // Over plain HTTP on a LAN address (a phone against the dev server) crypto.randomUUID is
  // missing; getRandomValues is not.
  it('still makes a random version 4 UUID outside a secure context', () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });

    const een = nieuweSessie();
    const twee = nieuweSessie();

    expect(een).toMatch(UUID);
    expect(twee).toMatch(UUID);
    expect(twee).not.toBe(een);
  });
});

describe('kiesScenario', () => {
  it('keeps the chosen scenario where gekozenScenario reads it', () => {
    kiesScenario('lh-ontbreekt');

    expect(opgeslagen.get(SCENARIO_SLEUTEL)).toBe('lh-ontbreekt');
    expect(gekozenScenario()).toBe('lh-ontbreekt');
  });

  it('does not fail when storage is blocked', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });

    expect(() => kiesScenario('lhk-een')).not.toThrow();
    expect(gekozenScenario()).toBe('bram');
  });
});

describe('voorDeBurger', () => {
  it("gives an ApiError's title and burgerActie", () => {
    const fout = new ApiError({
      status: 503,
      title: 'De berekening is nu niet beschikbaar',
      burgerActie: 'Probeer het over een paar minuten opnieuw.',
    });

    expect(voorDeBurger(fout)).toEqual({
      titel: 'De berekening is nu niet beschikbaar',
      burgerActie: 'Probeer het over een paar minuten opnieuw.',
    });
  });

  it('gives the general texts for any other error, never its message', () => {
    const algemeen = { titel: ER_GING_IETS_MIS, burgerActie: LATER_OPNIEUW };
    expect(voorDeBurger(new Error('kapot'))).toEqual(algemeen);
    expect(voorDeBurger('kapot')).toEqual(algemeen);
  });
});
