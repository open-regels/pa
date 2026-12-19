import { describe, expect, it, vi } from 'vitest';

import { OperatonError } from '../operaton/client.js';
import { leesPublicatie, RegelversiesFout } from './publicatie.js';

const URL_ = 'https://triplydb.example/datasets/geheim-adres/RONL/sparql';
const DIENST = 'https://regels.overheid.nl/services/pa-prognose-2026';
const STATUS = 'http://purl.org/adms/status/';
const iri = (nummer) => `${DIENST}/versions/${nummer}`;

/** One published version, as the list of a publication has it. */
const versie = (nummer, anders = {}) => ({
  version: iri(nummer),
  number: nummer,
  deploymentId: `deployment-${nummer.replace('.', '-')}`,
  decisionKey: 'pa_prognose_2026',
  issued: '2026-12-19',
  notes: `Wijziging van ${nummer}.`,
  status: `${STATUS}Completed`,
  ...anders,
});
const V1 = versie('2026.1', { status: `${STATUS}UnderDevelopment` });
const V2 = versie('2026.2');

/** The answer in SPARQL 1.1 JSON; a value that is undefined or null is an unbound variable. */
const antwoord = (versies, huidig = iri('2026.2')) => ({
  head: { vars: [] },
  results: {
    bindings: versies.map((rij) =>
      Object.fromEntries(
        Object.entries({ current: huidig, ...rij })
          .filter(([, value]) => value !== undefined && value !== null)
          .map(([naam, value]) => [naam, { type: 'literal', value }])
      )
    ),
  },
});
const response = (body, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const fetchMet = (...args) => vi.fn(async () => response(...args));
const lees = (versies, huidig) =>
  leesPublicatie({ url: URL_, fetch: fetchMet(antwoord(versies, huidig)) });
const foutVan = (opties) =>
  leesPublicatie({ url: URL_, ...opties }).then(
    () => undefined,
    (fout) => fout
  );

describe('leesPublicatie', () => {
  it('gives every version with its number, date, note and deployment', async () => {
    expect(await lees([V2, V1])).toEqual([
      {
        nummer: '2026.2',
        huidig: true,
        gepubliceerdOp: '2026-12-19',
        wijziging: 'Wijziging van 2026.2.',
        fictief: false,
        deploymentId: 'deployment-2026-2',
      },
      {
        nummer: '2026.1',
        huidig: false,
        gepubliceerdOp: '2026-12-19',
        wijziging: 'Wijziging van 2026.1.',
        fictief: true,
        deploymentId: 'deployment-2026-1',
      },
    ]);
  });

  it('puts the newest number first, by number and not as text', async () => {
    const nummers = async (...lijst) =>
      (
        await lees(
          lijst.map((n) => versie(n)),
          iri(lijst[0])
        )
      ).map((v) => v.nummer);
    expect(await nummers('2026.1', '2026.2')).toEqual(['2026.2', '2026.1']);
    expect(await nummers('2026.9', '2027.1', '2026.10')).toEqual(['2027.1', '2026.10', '2026.9']);
  });

  it('takes the current version from the publication, not from the order', async () => {
    const versies = await lees([V2, V1], iri('2026.1'));
    expect(versies.map((v) => [v.nummer, v.huidig])).toEqual([
      ['2026.2', false],
      ['2026.1', true],
    ]);
  });

  it('leaves out the note of a version without one', async () => {
    const [enige] = await lees([versie('2026.2', { notes: undefined })]);
    expect(enige).not.toHaveProperty('wijziging');
  });

  it('asks for this service only, without a login and without following a redirect', async () => {
    const fetch = fetchMet(antwoord([V2]));
    await leesPublicatie({ url: URL_, fetch });

    const [url, opties] = fetch.mock.calls[0];
    expect(url).toBe(URL_);
    expect(opties.method).toBe('POST');
    expect(opties.headers).toEqual({
      'Content-Type': 'application/sparql-query',
      Accept: 'application/sparql-results+json',
    });
    expect(opties.redirect).toBe('error');
    expect(opties.signal).toBeInstanceOf(AbortSignal);
    expect(opties.body).toContain(`<${DIENST}> dcat:hasVersion ?version`);
  });

  it.each([
    ['no version at all', antwoord([])],
    ['no current version', antwoord([V2, V1], null)],
    ['a current version that is not in the list', antwoord([V1])],
    ['the same version twice', antwoord([V2, V2])],
    ['the same number for two versions', antwoord([V2, { ...V1, number: '2026.2' }])],
    ['a version without a number', antwoord([V2, { ...V1, number: undefined }])],
    ['a version without a deployment', antwoord([V2, { ...V1, deploymentId: undefined }])],
    ['a version without a decision key', antwoord([V2, { ...V1, decisionKey: undefined }])],
    ['a version without a date', antwoord([V2, { ...V1, issued: undefined }])],
    ['a date that is no date', antwoord([{ ...V2, issued: '2026-13-41' }])],
    ['a day the month does not have', antwoord([{ ...V2, issued: '2026-02-30' }])],
    ['the key of another decision', antwoord([{ ...V2, decisionKey: 'iets_anders' }])],
    ['a version without a status', antwoord([{ ...V2, status: undefined }])],
    ['an unknown status', antwoord([{ ...V2, status: `${STATUS}Withdrawn` }])],
    ['a number outside the pattern', antwoord([{ ...V2, number: '2026.02' }])],
    ['an answer without rows', { results: {} }],
    ['an answer that is no JSON', 'geheim antwoord'],
    ['HTTP 500', 'geheim antwoord', 500],
  ])('refuses %s', async (_, body, status) => {
    const fout = await foutVan({ fetch: fetchMet(body, status) });

    expect(fout).toBeInstanceOf(RegelversiesFout);
    expect(`${fout.message}${fout.cause ?? ''}`).not.toMatch(/geheim/);
  });

  it('is an engine failure to the pages, which cope with those already', async () => {
    expect(await foutVan({ fetch: fetchMet('', 500) })).toBeInstanceOf(OperatonError);
  });

  it('stops after the time-out', async () => {
    const fetch = (_, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason));
      });
    const fout = await foutVan({ fetch, timeoutMs: 20 });
    expect(fout).toBeInstanceOf(RegelversiesFout);
    expect(fout.message).toMatch(/20 ms/);
  });

  it('waits 5 seconds by default', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    await lees([V2]);
    expect(timeout).toHaveBeenCalledWith(5000);
    timeout.mockRestore();
  });

  it('turns a network failure into an error without the address', async () => {
    const fout = await foutVan({
      fetch: async () => {
        throw new TypeError(`fetch failed for ${URL_}`);
      },
    });
    expect(fout).toBeInstanceOf(RegelversiesFout);
    expect(`${fout.message}${fout.cause ?? ''}`).not.toContain('geheim-adres');
  });

  it.each(['http://triplydb.example/sparql', 'geen adres', ''])(
    'asks nothing at an address that is not https: "%s"',
    async (url) => {
      const fetch = vi.fn();
      const fout = await foutVan({ url, fetch });
      expect(fout).toBeInstanceOf(RegelversiesFout);
      expect(fetch).not.toHaveBeenCalled();
    }
  );
});
