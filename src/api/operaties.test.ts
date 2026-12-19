import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { contractExample } from '../test/contractExamples';
import { ApiError } from './client';
import {
  addInkomsten,
  bevestigInkomsten,
  getPrognose,
  listRegelversies,
  getLoonheffingskorting,
  getSituatie,
  listInkomsten,
  listLoonheffingskorting,
  setLoonheffingskorting,
} from './operaties';

const json = (status: number, body: unknown, type = 'application/json') =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } })
  );

let fetch: ReturnType<typeof vi.fn>;

const verzoek = () => fetch.mock.calls[0] as [string, RequestInit];

beforeEach(() => {
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => undefined });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const antwoordMet = (status: number, body: unknown) => {
  fetch = vi.fn(() => json(status, body));
  vi.stubGlobal('fetch', fetch);
};

describe('one function per operation', () => {
  it('getSituatie reads /situatie', async () => {
    antwoordMet(200, contractExample('getSituatie', 200));

    const situatie = await getSituatie();

    expect(verzoek()[0]).toBe('/api/v1/situatie');
    expect(situatie.persoon.id).toMatch(/^p-/);
  });

  it('listInkomsten reads /inkomsten', async () => {
    antwoordMet(200, contractExample('listInkomsten', 200));

    const inkomsten = await listInkomsten();

    expect(verzoek()[0]).toBe('/api/v1/inkomsten');
    expect(inkomsten.bronnen.length).toBeGreaterThan(0);
  });

  it('addInkomsten posts the lijfrente as typed and returns the new source', async () => {
    antwoordMet(201, contractExample('addInkomsten', 201));
    const lijfrente = {
      naam: 'Verzekeraar Zekerheid',
      brutoJaar: '5000',
      alOntvangen: '3350',
      ingehoudenLh: '598',
      ingehoudenZvw: '162,48',
      lhkStatus: 'NEE' as const,
    };

    const bron = await addInkomsten(lijfrente);

    const [url, init] = verzoek();
    expect(url).toBe('/api/v1/inkomsten');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(lijfrente);
    expect(bron.type).toBe('LIJFRENTE');
  });

  it('bevestigInkomsten posts the confirmation', async () => {
    fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetch);

    await expect(bevestigInkomsten()).resolves.toBeUndefined();

    expect(verzoek()[0]).toBe('/api/v1/inkomsten/bevestiging');
    expect(verzoek()[1].method).toBe('POST');
  });

  it('listLoonheffingskorting reads /loonheffingskorting', async () => {
    antwoordMet(200, contractExample('listLoonheffingskorting', 200));

    const lhk = await listLoonheffingskorting();

    expect(verzoek()[0]).toBe('/api/v1/loonheffingskorting');
    expect(lhk.rijen.length).toBeGreaterThan(0);
  });

  it('getLoonheffingskorting reads one source by its id', async () => {
    antwoordMet(200, contractExample('getLoonheffingskorting', 200));

    const rij = await getLoonheffingskorting('b-3k9q');

    const [url, init] = verzoek();
    expect(url).toBe('/api/v1/loonheffingskorting/b-3k9q');
    expect(init.method).toBe('GET');
    expect(rij.uitvoerder).toBe('SVB');
  });

  it('setLoonheffingskorting puts the status for one source', async () => {
    antwoordMet(200, contractExample('setLoonheffingskorting', 200));

    const rij = await setLoonheffingskorting('b-7m2x', 'NEE');

    const [url, init] = verzoek();
    expect(url).toBe('/api/v1/loonheffingskorting/b-7m2x');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body as string)).toEqual({ status: 'NEE' });
    expect(rij.herkomst).toBe('BURGER');
  });

  it('getPrognose reads the 2026 forecast, with the payer or the version when given', async () => {
    antwoordMet(200, contractExample('getPrognose', 200));

    await getPrognose();
    await getPrognose({ instantie: 'b-7m2x' });
    await getPrognose({ regelversie: '2026.1' });

    expect((fetch.mock.calls[0] as [string])[0]).toBe('/api/v1/prognoses/2026');
    expect((fetch.mock.calls[1] as [string])[0]).toBe('/api/v1/prognoses/2026?instantie=b-7m2x');
    expect((fetch.mock.calls[2] as [string])[0]).toBe('/api/v1/prognoses/2026?regelversie=2026.1');
  });

  it('listRegelversies reads the published versions', async () => {
    antwoordMet(200, contractExample('listRegelversies', 200));

    const { versies } = await listRegelversies();

    expect(verzoek()[0]).toBe('/api/v1/regelversies');
    expect(versies.map((v) => [v.nummer, v.huidig, v.fictief])).toEqual([
      ['2026.2', true, false],
      ['2026.1', false, true],
    ]);
  });

  it('getPrognose throws the 503 problem as an ApiError', async () => {
    fetch = vi.fn(() => json(503, contractExample('getPrognose', 503), 'application/problem+json'));
    vi.stubGlobal('fetch', fetch);

    await expect(getPrognose()).rejects.toBeInstanceOf(ApiError);
  });
});
