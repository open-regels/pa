import { describe, expect, it, vi } from 'vitest';

import { voorbeeldUitkomst } from '../../test/uitkomst.js';
import {
  BESLISSING,
  OperatonError,
  createOperatonClient,
  evaluateDefinition,
  evaluatePrognose,
  operatonConfig,
  zoekDefinitie,
} from './client.js';

const LOKAAL = { baseUrl: 'http://localhost:8081/engine-rest', user: 'demo', password: 'demo' };
const PUBLIEK = {
  baseUrl: 'https://operaton.open-regels.nl/engine-rest',
  user: 'demo',
  password: 'demo',
};
const DEMO_AUTH = `Basic ${Buffer.from('demo:demo').toString('base64')}`;

// Request data that must never show up in an error.
const GEBOORTEDATUM = '1958-05-12';
const BRON_ID = 'b-7m2x';
const VARIABELEN = {
  persoon: { type: 'Json', value: JSON.stringify({ geboortedatum: GEBOORTEDATUM }) },
};
const UITKOMST = voorbeeldUitkomst();
const DEFINITIE = {
  id: 'pa_prognose_2026:3:4c2e9a71',
  key: BESLISSING,
  version: 3,
  versionTag: '2026.2',
};
const DEFINITIE_4 = {
  id: 'pa_prognose_2026:4:9d1f0b22',
  key: BESLISSING,
  version: 4,
  versionTag: '2026.2',
};
const ZOEK_URL =
  'http://localhost:8081/engine-rest/decision-definition?key=pa_prognose_2026&versionTag=2026.2' +
  '&sortBy=version&sortOrder=desc&maxResults=1';
const evaluatieUrl = (id) =>
  `http://localhost:8081/engine-rest/decision-definition/${encodeURIComponent(id)}/evaluate`;

const antwoord = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const resultaat = (value) => [{ resultaat: { type: null, value, valueInfo: null } }];

/** A fetch that answers the given responses in turn. */
const fetchMet = (...antwoorden) => vi.fn(async () => antwoorden.shift());

/** An engine double: version reads and evaluations each answer from their own queue. */
const nepEngine = ({ versies = [antwoord(200, [DEFINITIE])], evaluaties = [] } = {}) =>
  vi.fn(async (url) => (url.endsWith('/evaluate') ? evaluaties.shift() : versies.shift()));

const authVan = (fetch, call = 0) => fetch.mock.calls[call][1].headers?.Authorization;

/** Every own property of an error, its message and its stack, as one text. */
const alles = (fout) =>
  [
    fout.message,
    fout.stack,
    ...Object.getOwnPropertyNames(fout).map((naam) => JSON.stringify(fout[naam])),
  ].join('\n');

describe('evaluateDefinition', () => {
  it('posts the variables to the definition id and returns the result context', async () => {
    const fetch = fetchMet(antwoord(200, resultaat(UITKOMST)));
    const uitkomst = await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch });

    expect(uitkomst).toEqual(UITKOMST);
    const [url, opties] = fetch.mock.calls[0];
    expect(url).toBe(evaluatieUrl(DEFINITIE.id));
    expect(opties.method).toBe('POST');
    expect(opties.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(opties.body)).toEqual({ variables: VARIABELEN });
    expect(opties.redirect).toBe('error');
    expect(opties.signal).toBeInstanceOf(AbortSignal);
  });

  it.each(['http://localhost:8081/engine-rest', 'http://127.0.0.1:8081/engine-rest'])(
    'sends the credentials to the local engine %s',
    async (baseUrl) => {
      const fetch = fetchMet(antwoord(200, resultaat(UITKOMST)));
      await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, baseUrl, fetch });
      expect(authVan(fetch)).toBe(DEMO_AUTH);
    }
  );

  it.each([
    PUBLIEK.baseUrl,
    'http://localhost.example.org:8081/engine-rest',
    'http://my-localhost:8081/engine-rest',
    'http://127.0.0.1@evil.example/engine-rest',
    'http://user@127.0.0.1@evil.example/engine-rest',
  ])('never sends credentials to %s', async (baseUrl) => {
    const fetch = fetchMet(antwoord(200, resultaat(UITKOMST)));
    await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...PUBLIEK, baseUrl, fetch });
    expect(authVan(fetch)).toBeUndefined();
    expect(JSON.stringify(fetch.mock.calls[0][1].headers)).not.toContain('Basic');
  });

  it('keeps the status, the engine type and code, never the engine message', async () => {
    const fetch = fetchMet(
      antwoord(500, {
        type: 'ProcessEngineException',
        message: `ENGINE-22004 Cannot convert value '${GEBOORTEDATUM}' of source ${BRON_ID}`,
      })
    );
    const fout = await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch }).catch(
      (e) => e
    );

    expect(fout).toBeInstanceOf(OperatonError);
    expect(fout).toMatchObject({
      status: 500,
      type: 'ProcessEngineException',
      code: 'ENGINE-22004',
    });
    expect(fout.message).toBe(
      'Evaluation of pa_prognose_2026 failed (500 ProcessEngineException ENGINE-22004)'
    );
    for (const verboden of [GEBOORTEDATUM, BRON_ID, 'Cannot convert', 'demo']) {
      expect(alles(fout)).not.toContain(verboden);
    }
  });

  it('keeps no code when the engine message does not start with one', async () => {
    const fetch = fetchMet(
      antwoord(400, { type: 'InvalidRequestException', message: `Bad value ${GEBOORTEDATUM}` })
    );
    const fout = await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch }).catch(
      (e) => e
    );
    expect(fout.code).toBeUndefined();
    expect(fout.message).toBe(
      'Evaluation of pa_prognose_2026 failed (400 InvalidRequestException)'
    );
    expect(alles(fout)).not.toContain(GEBOORTEDATUM);
  });

  it('throws on a non-2xx without a JSON body', async () => {
    const fetch = fetchMet(new Response('<html>Bad gateway</html>', { status: 502 }));
    const fout = await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch }).catch(
      (e) => e
    );
    expect(fout).toBeInstanceOf(OperatonError);
    expect(fout.message).toBe('Evaluation of pa_prognose_2026 failed (502)');
  });

  const zonder = (pad) => {
    const uitkomst = voorbeeldUitkomst();
    const [deel, veld] = pad.split('.');
    if (veld) delete uitkomst[deel][veld];
    else delete uitkomst[deel];
    return uitkomst;
  };

  it.each([
    ['no F12', zonder('F12'), 'F12'],
    ['F12 without status', zonder('F12.status'), 'F12.status'],
    ['F12 without redenen', zonder('F12.redenen'), 'F12.redenen'],
    ['F12 without ontbrekend', zonder('F12.ontbrekend'), 'F12.ontbrekend'],
    ['no parameters', zonder('parameters'), 'parameters'],
    ['parameters without waarden', zonder('parameters.waarden'), 'parameters.waarden'],
    ['no F05', zonder('F05'), 'F05'],
    ['no scenarios', zonder('scenarios'), 'scenarios'],
    ['a null result', null, 'result context'],
    ['a status at the top only', { status: 'BEREKEND' }, 'parameters'],
  ])('throws on a result with %s, without request data', async (_, value, deel) => {
    const fetch = fetchMet(antwoord(200, resultaat(value)));
    const fout = await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch }).catch(
      (e) => e
    );
    expect(fout).toBeInstanceOf(OperatonError);
    expect(fout.message).toBe(
      `Evaluation of pa_prognose_2026 gave a result without a valid ${deel}`
    );
    expect(alles(fout)).not.toContain(GEBOORTEDATUM);
  });

  // Malformed elements the trace would otherwise trip over with a TypeError (a 500), so the
  // pages take their engine-failure path instead (plan Task 10, deferred minor).
  const metF12 = (veld, lijst) => {
    const uitkomst = voorbeeldUitkomst();
    uitkomst.F12[veld] = lijst;
    return uitkomst;
  };
  const metParameterBronnen = (bronnen) => {
    const uitkomst = voorbeeldUitkomst();
    uitkomst.parameters.waarden[0].bronnen = bronnen;
    return uitkomst;
  };

  it.each([
    ['a null F12 reden', metF12('redenen', [null]), 'F12.redenen'],
    ['an F12 reden without a code', metF12('redenen', [{ bronId: 'b-7m2x' }]), 'F12.redenen'],
    ['an F12 reden as a number', metF12('redenen', [3]), 'F12.redenen'],
    [
      'an F12 reden with a bronId object',
      metF12('redenen', [{ code: 'LHK_ONBEKEND', bronId: {} }]),
      'F12.redenen',
    ],
    ['a null F12 ontbrekend item', metF12('ontbrekend', [null]), 'F12.ontbrekend'],
    ['a list as an F12 ontbrekend item', metF12('ontbrekend', [['D14']]), 'F12.ontbrekend'],
    ['a null parameter source', metParameterBronnen([null]), 'parameters.waarden[].bronnen'],
    [
      'a parameter source as text',
      metParameterBronnen(['Wet IB 2001']),
      'parameters.waarden[].bronnen',
    ],
  ])('throws an OperatonError, not a TypeError, on %s', async (_, value, deel) => {
    const fetch = fetchMet(antwoord(200, resultaat(value)));
    const fout = await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch }).catch(
      (e) => e
    );
    expect(fout).toBeInstanceOf(OperatonError);
    expect(fout.message).toBe(
      `Evaluation of pa_prognose_2026 gave a result without a valid ${deel}`
    );
  });

  it('accepts F12 reasons as codes or as { code, bronId }', async () => {
    const uitkomst = metF12('redenen', [
      'PARAMETERS_TE_BEVESTIGEN',
      { code: 'LHK_ONBEKEND', bronId: 'b-7m2x' },
    ]);
    const fetch = fetchMet(antwoord(200, resultaat(uitkomst)));

    await expect(
      evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch })
    ).resolves.toEqual(uitkomst);
  });

  const met = (deel, waarde) => ({ ...voorbeeldUitkomst(), [deel]: waarde });

  it.each([
    ['F01 as a list', met('F01', []), 'F01.binnenScope'],
    [
      'F01 with binnenScope null',
      met('F01', { binnenScope: null, reden: null }),
      'F01.binnenScope',
    ],
    ['F01 with binnenScope "true"', met('F01', { binnenScope: 'true' }), 'F01.binnenScope'],
    ['F01 with a reden object', met('F01', { binnenScope: false, reden: {} }), 'F01.reden'],
    ['F02 with aowHeelJaar null', met('F02', { aowHeelJaar: null }), 'F02.aowHeelJaar'],
    [
      'F02 without the limit',
      met('F02', { aowHeelJaar: true, eersteSchijfGrens: null }),
      'F02.eersteSchijfGrens',
    ],
    ['F11 as a number', met('F11', 3), 'F11.signaal'],
    [
      'F11 with signaal null',
      met('F11', { aantalJa: 3, onbekend: [], signaal: null }),
      'F11.signaal',
    ],
    [
      'F11 with aantalJa 2.5',
      met('F11', { aantalJa: 2.5, onbekend: [], signaal: true }),
      'F11.aantalJa',
    ],
    [
      'F11 with aantalJa null',
      met('F11', { aantalJa: null, onbekend: [], signaal: true }),
      'F11.aantalJa',
    ],
    [
      'F11 with onbekend null',
      met('F11', { aantalJa: 3, onbekend: null, signaal: true }),
      'F11.onbekend',
    ],
    [
      'F11 with objects in onbekend',
      met('F11', { aantalJa: 2, onbekend: [{ bronId: 'b-p4tz' }], signaal: true }),
      'F11.onbekend',
    ],
    [
      'F11 with a payer id in onbekend',
      met('F11', { aantalJa: 2, onbekend: ['P1'], signaal: true }),
      'F11.onbekend',
    ],
  ])('throws on a rule output with %s', async (_, value, deel) => {
    const fetch = fetchMet(antwoord(200, resultaat(value)));
    const fout = await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch }).catch(
      (e) => e
    );
    expect(fout).toBeInstanceOf(OperatonError);
    expect(fout.message).toBe(
      `Evaluation of pa_prognose_2026 gave a result without a valid ${deel}`
    );
  });

  it('accepts F01, F02 and F11 that are null, and F02 without a limit when not all year', async () => {
    for (const uitkomst of [
      met('F01', null),
      met('F02', null),
      met('F11', null),
      met('F02', { aowHeelJaar: false, eersteSchijfGrens: null, tariefgroep: 'GEEN' }),
      met('F11', { aantalJa: 2, onbekend: ['b-p4tz'], signaal: true }),
    ]) {
      const fetch = fetchMet(antwoord(200, resultaat(uitkomst)));
      await expect(
        evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch })
      ).resolves.toEqual(uitkomst);
    }
  });

  it('accepts a decision part that is null', async () => {
    const uitkomst = { ...voorbeeldUitkomst(), scenarios: null };
    const fetch = fetchMet(antwoord(200, resultaat(uitkomst)));
    const ontvangen = await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch });
    expect(ontvangen.scenarios).toBeNull();
  });

  it.each([
    ['no results', []],
    ['two results', [...resultaat(UITKOMST), ...resultaat(UITKOMST)]],
    ['no list', { resultaat: UITKOMST }],
    ['two outputs', [{ a: { value: UITKOMST }, b: { value: UITKOMST } }]],
  ])('throws on %s', async (_, body) => {
    const fetch = fetchMet(antwoord(200, body));
    const fout = await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch }).catch(
      (e) => e
    );
    expect(fout).toBeInstanceOf(OperatonError);
    expect(alles(fout)).not.toContain(GEBOORTEDATUM);
  });

  it('throws when the engine does not answer in time', async () => {
    // A fetch that only ends when its signal aborts, as the real one does.
    const fetch = vi.fn(
      (_, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
        })
    );
    const fout = await evaluateDefinition(VARIABELEN, DEFINITIE.id, {
      ...LOKAAL,
      fetch,
      timeoutMs: 20,
    }).catch((e) => e);
    expect(fout).toBeInstanceOf(OperatonError);
    expect(fout.message).toMatch(/did not answer within 20 ms/);
  });

  it('waits 10 seconds by default', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const fetch = fetchMet(antwoord(200, resultaat(UITKOMST)));
    await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch });
    expect(timeout).toHaveBeenCalledWith(10_000);
    timeout.mockRestore();
  });

  it('turns a network failure into an error without its details', async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError(`fetch failed for ${GEBOORTEDATUM}`);
    });
    const fout = await evaluateDefinition(VARIABELEN, DEFINITIE.id, { ...LOKAAL, fetch }).catch(
      (e) => e
    );
    expect(fout).toBeInstanceOf(OperatonError);
    expect(alles(fout)).not.toContain(GEBOORTEDATUM);
  });
});

const PUBLIC_ENGINE = 'https://operaton.open-regels.nl/engine-rest/decision-definition';
const V2 = { nummer: '2026.2', huidig: true, fictief: false, deploymentId: 'd-2' };
const V1 = { nummer: '2026.1', huidig: false, fictief: true, deploymentId: 'd-1' };
const zonderDeployment = { nummer: '2026.2', huidig: true, fictief: false };

describe('zoekDefinitie on a public engine', () => {
  it('finds the decision in the published deployment, never the newest one', async () => {
    const fetch = fetchMet(antwoord(200, [DEFINITIE]));
    expect(await zoekDefinitie(V2, { ...PUBLIEK, fetch })).toEqual({
      versie: 3,
      definitieId: DEFINITIE.id,
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${PUBLIC_ENGINE}?deploymentId=d-2&key=pa_prognose_2026`,
    ]);
    const [, opties] = fetch.mock.calls[0];
    expect(opties.method).toBe('GET');
    expect(opties.redirect).toBe('error');
    expect(authVan(fetch)).toBeUndefined();
  });

  it.each([
    ['no definition', []],
    ['two definitions', [DEFINITIE, DEFINITIE_4]],
    ['another decision', [{ ...DEFINITIE, key: 'iets_anders' }]],
    ['another version of the rules', [{ ...DEFINITIE, versionTag: '2026.1' }]],
    ['a definition without a version of the rules', [{ ...DEFINITIE, versionTag: null }]],
    ['a definition without a number', [{ ...DEFINITIE, version: undefined }]],
    ['a definition without an id', [{ ...DEFINITIE, id: undefined }]],
    ['no list', DEFINITIE],
  ])('refuses %s, and evaluates nothing', async (_, body) => {
    const fetch = fetchMet(antwoord(200, body));
    await expect(evaluatePrognose(VARIABELEN, V2, { ...PUBLIEK, fetch })).rejects.toBeInstanceOf(
      OperatonError
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('refuses a version without a deployment, without asking the engine', async () => {
    const fetch = vi.fn();
    await expect(zoekDefinitie(zonderDeployment, { ...PUBLIEK, fetch })).rejects.toBeInstanceOf(
      OperatonError
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('passes an engine failure on', async () => {
    const fetch = fetchMet(antwoord(404, { type: 'RestException', message: 'No such thing' }));
    await expect(zoekDefinitie(V2, { ...PUBLIEK, fetch })).rejects.toThrow(/404/);
  });
});

describe('zoekDefinitie on a local engine', () => {
  it('finds the newest definition with the version tag', async () => {
    const fetch = fetchMet(antwoord(200, [DEFINITIE]));
    expect(await zoekDefinitie(zonderDeployment, { ...LOKAAL, fetch })).toEqual({
      versie: 3,
      definitieId: DEFINITIE.id,
    });
    expect(fetch.mock.calls[0][0]).toBe(ZOEK_URL);
    expect(authVan(fetch)).toBe(DEMO_AUTH);
  });

  it('refuses an engine that has no such version', async () => {
    const fetch = fetchMet(antwoord(200, []));
    await expect(zoekDefinitie(zonderDeployment, { ...LOKAAL, fetch })).rejects.toBeInstanceOf(
      OperatonError
    );
  });
});

describe('createOperatonClient', () => {
  /** The published list: what the client asks of it, and its answer now. */
  const regelversiesMet = (...versies) => ({
    versie: vi.fn(async (nummer) =>
      versies.find((v) => (nummer === undefined ? v.huidig : v.nummer === nummer))
    ),
  });
  const maak = (fetch, regelversies = regelversiesMet(zonderDeployment)) =>
    createOperatonClient({ ...LOKAAL, fetch }, { regelversies });

  it('evaluates the current version, by definition id, and names it', async () => {
    const fetch = nepEngine({ evaluaties: [antwoord(200, resultaat(UITKOMST))] });

    expect(await maak(fetch).evaluatePrognose(VARIABELEN)).toEqual({
      uitkomst: UITKOMST,
      regelversie: {
        nummer: '2026.2',
        huidig: true,
        fictief: false,
        versie: 3,
        definitieId: DEFINITIE.id,
      },
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([ZOEK_URL, evaluatieUrl(DEFINITIE.id)]);
    expect(authVan(fetch, 1)).toBe(DEMO_AUTH);
  });

  it('evaluates the version with the number it is given', async () => {
    const eerder = {
      ...DEFINITIE,
      id: 'pa_prognose_2026:2:eerder',
      versionTag: '2026.1',
      version: 2,
    };
    const fetch = nepEngine({
      versies: [antwoord(200, [eerder])],
      evaluaties: [antwoord(200, resultaat(UITKOMST))],
    });
    const client = createOperatonClient(
      { ...PUBLIEK, fetch },
      { regelversies: regelversiesMet(V2, V1) }
    );

    const { regelversie } = await client.evaluatePrognose(VARIABELEN, { nummer: '2026.1' });

    expect(regelversie).toEqual({
      nummer: '2026.1',
      huidig: false,
      fictief: true,
      versie: 2,
      definitieId: eerder.id,
    });
    expect(fetch.mock.calls[0][0]).toContain('deploymentId=d-1');
  });

  it('evaluates nothing for a number that is not published', async () => {
    const fetch = vi.fn();
    await expect(
      maak(fetch).evaluatePrognose(VARIABELEN, { nummer: '2026.9' })
    ).rejects.toBeInstanceOf(OperatonError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks for the published list at every evaluation, and offers it to the resources', async () => {
    const regelversies = regelversiesMet(zonderDeployment);
    const fetch = nepEngine({
      versies: [antwoord(200, [DEFINITIE]), antwoord(200, [DEFINITIE_4])],
      evaluaties: [antwoord(200, resultaat(UITKOMST)), antwoord(200, resultaat(UITKOMST))],
    });
    const client = maak(fetch, regelversies);

    await client.evaluatePrognose(VARIABELEN);
    expect((await client.evaluatePrognose(VARIABELEN)).regelversie.versie).toBe(4);
    expect(regelversies.versie).toHaveBeenCalledTimes(2);
    expect(client.regelversies).toBe(regelversies);
  });

  it('recovers at the next evaluation from a failed read of the engine', async () => {
    const fetch = nepEngine({
      versies: [antwoord(503, {}), antwoord(200, [DEFINITIE])],
      evaluaties: [antwoord(200, resultaat(UITKOMST))],
    });
    const client = maak(fetch);
    await expect(client.evaluatePrognose(VARIABELEN)).rejects.toBeInstanceOf(OperatonError);
    expect((await client.evaluatePrognose(VARIABELEN)).regelversie.versie).toBe(3);
  });

  it('does not retry a failed evaluation', async () => {
    const fetch = nepEngine({ evaluaties: [antwoord(500, {})] });
    await expect(maak(fetch).evaluatePrognose(VARIABELEN)).rejects.toThrow(/500/);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('operatonConfig', () => {
  it('defaults to the local engine with the demo login', () => {
    expect(operatonConfig({})).toEqual(LOKAAL);
  });

  it('reads the address and the local login from the environment', () => {
    expect(
      operatonConfig({
        OPERATON_BASE_URL: 'http://127.0.0.1:8081/engine-rest/',
        OPERATON_USER: 'tester',
        OPERATON_PASSWORD: 'geheim',
      })
    ).toEqual({ baseUrl: 'http://127.0.0.1:8081/engine-rest', user: 'tester', password: 'geheim' });
  });

  it('has no login for an engine that is not local', () => {
    expect(
      operatonConfig({
        OPERATON_BASE_URL: PUBLIEK.baseUrl,
        OPERATON_USER: 'demo',
        OPERATON_PASSWORD: 'demo',
      })
    ).toEqual({ baseUrl: PUBLIEK.baseUrl });
  });
});
