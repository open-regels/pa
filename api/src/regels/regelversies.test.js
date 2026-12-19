import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OPGENOMEN } from './opgenomen.js';
import { RegelversiesFout } from './publicatie.js';
import { createRegelversies } from './regelversies.js';

const MINUUT = 60_000;
const UUR = 60 * MINUUT;
const env = { REGELVERSIES_SPARQL_URL: 'https://triplydb.example/sparql' };
const DIENST = 'https://regels.overheid.nl/services/pa-prognose-2026';

/** A publication with both versions, `huidig` the current one. */
const publicatie = (huidig) => () =>
  new Response(
    JSON.stringify({
      results: {
        bindings: ['2026.1', '2026.2'].map((nummer) =>
          Object.fromEntries(
            Object.entries({
              current: `${DIENST}/versions/${huidig}`,
              version: `${DIENST}/versions/${nummer}`,
              number: nummer,
              deploymentId: `d-${nummer}`,
              decisionKey: 'pa_prognose_2026',
              issued: '2026-12-19',
              status: 'http://purl.org/adms/status/Completed',
            }).map(([naam, value]) => [naam, { value }])
          )
        ),
      },
    })
  );
const stuk = () => new Response('', { status: 500 });

let nu;
let antwoorden;
let fetch;
const maak = (opties = {}) =>
  createRegelversies({ env, lokaal: false, fetch, klok: () => nu, ...opties });
const huidigVan = async (regelversies) => (await regelversies.versie()).nummer;

beforeEach(() => {
  nu = Date.parse('2026-12-19T12:00:00Z');
  antwoorden = publicatie('2026.2');
  fetch = vi.fn(async () => antwoorden());
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the published list', () => {
  it('is read once in 5 minutes; then a new current version counts', async () => {
    const regelversies = maak();
    expect(await huidigVan(regelversies)).toBe('2026.2');

    antwoorden = publicatie('2026.1');
    nu += 5 * MINUUT - 1;
    expect(await huidigVan(regelversies)).toBe('2026.2');
    expect(fetch).toHaveBeenCalledTimes(1);

    nu += 1;
    expect(await huidigVan(regelversies)).toBe('2026.1');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('is read once for calls at the same moment', async () => {
    const regelversies = maak();
    const lijsten = await Promise.all(Array.from({ length: 10 }, () => regelversies.lijst()));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(new Set(lijsten).size).toBe(1);
  });

  it('stays in use after a failed read, which is tried again after a minute', async () => {
    const regelversies = maak();
    await regelversies.lijst();
    antwoorden = stuk;
    nu += 5 * MINUUT;

    expect(await huidigVan(regelversies)).toBe('2026.2');
    nu += MINUUT - 1;
    expect(await huidigVan(regelversies)).toBe('2026.2');
    expect(fetch).toHaveBeenCalledTimes(2);

    antwoorden = publicatie('2026.1');
    nu += 1;
    expect(await huidigVan(regelversies)).toBe('2026.1');
  });

  it('is not used when it is older than 24 hours', async () => {
    const regelversies = maak();
    await regelversies.lijst();
    antwoorden = stuk;

    nu += 24 * UUR;
    expect(await huidigVan(regelversies)).toBe('2026.2');
    // Within the minute without a new read, too.
    nu += 1;
    await expect(regelversies.lijst()).rejects.toBeInstanceOf(RegelversiesFout);
  });

  it('is an error when it was never read; a call within the minute fails at once', async () => {
    antwoorden = stuk;
    const regelversies = maak();
    await expect(regelversies.lijst()).rejects.toBeInstanceOf(RegelversiesFout);
    await expect(regelversies.lijst()).rejects.toBeInstanceOf(RegelversiesFout);
    expect(fetch).toHaveBeenCalledTimes(1);

    antwoorden = publicatie('2026.2');
    nu += MINUUT;
    expect(await huidigVan(regelversies)).toBe('2026.2');
  });

  it('says in the log that a read failed, without the address', async () => {
    antwoorden = stuk;
    await expect(maak().lijst()).rejects.toThrow();
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(console.warn.mock.calls.join()).not.toContain('triplydb.example');
  });
});

describe('the source of the list', () => {
  it('is the recorded list for a local engine, also with an address set', async () => {
    const regelversies = maak({ lokaal: true });
    expect(await regelversies.lijst()).toBe(OPGENOMEN);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('is never the recorded list for a public engine', async () => {
    await expect(maak({ env: {} }).lijst()).rejects.toBeInstanceOf(RegelversiesFout);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('versie', () => {
  it('gives the current version, the one asked for, or none', async () => {
    const regelversies = maak();
    expect((await regelversies.versie()).nummer).toBe('2026.2');
    expect(await regelversies.versie('2026.1')).toMatchObject({
      nummer: '2026.1',
      huidig: false,
      deploymentId: 'd-2026.1',
    });
    expect(await regelversies.versie('2026.9')).toBeUndefined();
  });
});
