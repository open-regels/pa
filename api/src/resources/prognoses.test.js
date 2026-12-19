import { readFileSync } from 'node:fs';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  EERDERE_REGELVERSIE,
  maakApi,
  onbereikbaar,
  onleesbareRegelversies,
  REGELVERSIE,
  WALKTHROUGH,
} from '../../test/api.js';
import { examplesFor, expectValidResponse } from '../../test/contract.js';
import { berekeningId, invoerUitSpoor } from '../rekenen/spoor.js';

const voorbeelden = examplesFor('getPrognose', 200);
const nietGevonden = examplesFor('getPrognose', 404);
const nietBeschikbaar = examplesFor('getPrognose', 503);
const onleesbaar = examplesFor('getPrognose', 400);

// The lijfrente gets a fresh id; the contract's example and the bram fixture use b-9fwd.
const LIJFRENTE = 'b-9fwd';
const metId = (waarde, id) => JSON.parse(JSON.stringify(waarde).replaceAll(LIJFRENTE, id));

/** A fixture DMN result (test/fixtures), a fresh copy, the lijfrente's id replaced. */
const fixture = (naam, lijfrenteId = LIJFRENTE) =>
  metId(
    JSON.parse(
      readFileSync(new URL(`../../test/fixtures/uitkomst-${naam}.json`, import.meta.url), 'utf8')
    ),
    lijfrenteId
  );

const centen = (bedrag) => Math.round(bedrag * 100);

/** Every number in a value, with its path. */
function getallen(waarde, pad = '') {
  if (typeof waarde === 'number') return [[pad, waarde]];
  if (waarde === null || typeof waarde !== 'object') return [];
  return Object.entries(waarde).flatMap(([sleutel, deel]) => getallen(deel, `${pad}.${sleutel}`));
}

/**
 * The trace against the contract's example, made from the engine's output (Task 18): equal in
 * full but for the time of the calculation.
 */
function expectSpoorAlsVoorbeeld(spoor, voorbeeld) {
  const zonderTijd = (s) => {
    const rest = { ...s };
    delete rest.berekendOp;
    return rest;
  };
  expect(zonderTijd(spoor)).toEqual(zonderTijd(voorbeeld));
}

/**
 * Bram's trace for the lijfrente's fresh id (the walkthrough's) instead of b-9fwd. The payer
 * aliases (D09) are numbered over the sources sorted by `bronId` (operaton/invoer.js) and the id
 * hashes the input, so both are computed again for the fresh id: one alias per payer of the
 * trace, numbered in the new order, and the id of the input that gives.
 */
function metVerseLijfrente(voorbeeld, lijfrenteId) {
  const spoor = metId(voorbeeld, lijfrenteId);
  const d09 = spoor.invoer.filter((i) => i.gegeven === 'D09');
  const nieuweAlias = new Map();
  for (const { waarde } of [...d09].sort((x, y) => (x.bronId < y.bronId ? -1 : 1))) {
    if (!nieuweAlias.has(waarde)) nieuweAlias.set(waarde, `P${nieuweAlias.size + 1}`);
  }
  for (const item of d09) item.waarde = nieuweAlias.get(item.waarde);
  spoor.berekeningId = berekeningId(
    invoerUitSpoor(spoor.invoer),
    spoor.regelversie,
    spoor.parameterset.id
  );
  return spoor;
}

/** The decision input the API sent, unwrapped from its variables. */
const verzondenInvoer = (api) => {
  const [variables] = api.client.evaluatePrognose.mock.calls.at(-1);
  return Object.fromEntries(
    Object.entries(variables).map(([naam, { value }]) => [naam, JSON.parse(value)])
  );
};

/** The stored engine trace of a scenario (test/dmn/traces), whose result is the fixture. */
const opgeslagenSpoor = (naam) =>
  JSON.parse(readFileSync(new URL(`../../test/dmn/traces/${naam}.json`, import.meta.url), 'utf8'));

const zonderSpoor = (body) => {
  const rest = { ...body };
  delete rest.spoor;
  return rest;
};

/**
 * Bram after the walkthrough: the lijfrente added and the list confirmed. `wijzig` may change
 * the bram fixture for a call, with the call's variables.
 */
async function bramNaWalkthrough(wijzig = (uitkomst) => uitkomst) {
  let lijfrenteId = LIJFRENTE;
  const api = maakApi({
    uitkomst: (variables, nummer) => wijzig(fixture('bram', lijfrenteId), variables, nummer),
  });
  const { body } = await api.verzoek('POST', '/inkomsten', { body: WALKTHROUGH });
  lijfrenteId = body.id;
  await api.verzoek('POST', '/inkomsten/bevestiging');
  return { api, lijfrenteId };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /prognoses/2026 for bram', () => {
  it('equals the contract example, INDICATIEF with two reasons and a balance of 10635.49', async () => {
    const { api, lijfrenteId } = await bramNaWalkthrough();

    const response = await api.verzoek('GET', '/prognoses/2026');

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    const voorbeeld = metId(voorbeelden.bram, lijfrenteId);
    expect(zonderSpoor(response.body)).toEqual(zonderSpoor(voorbeeld));
    expect(response.body.status.code).toBe('INDICATIEF');
    expect(response.body.status.redenen).toHaveLength(2);
    expect(response.body.prognose.saldo).toEqual({ soort: 'BIJBETALEN', bedrag: 10635.49 });
    expect(api.client.evaluatePrognose).toHaveBeenCalledTimes(1);
  });

  it('has breakdown rows that sum to the balance', async () => {
    const { api } = await bramNaWalkthrough();

    const { body } = await api.verzoek('GET', '/prognoses/2026');

    const rijen = body.prognose.opbouw;
    const saldo = rijen.at(-1);
    expect(saldo.code).toBe('SALDO');
    const som = rijen.slice(0, -1).reduce((totaal, rij) => totaal + centen(rij.bedrag), 0);
    expect(som).toBe(centen(saldo.bedrag));
    expect(saldo.bedrag).toBe(body.prognose.saldo.bedrag);
  });

  // The decision's saldo is signed and its saldoBedrag never negative (owner, 10 December
  // 2026): the SALDO row shows the signed amount, so a refund adds up too.
  it('has breakdown rows that sum to a refund, shown as TERUGKRIJGEN with a positive amount', async () => {
    const { api } = await bramNaWalkthrough((uitkomst) => {
      // 12994.16 − 1466.12 + 2667.50 − 14695.54 − 0 = −500.
      Object.assign(uitkomst.scenarios.A, {
        ingehoudenLh: 12028.03,
        ingehouden: 14695.54,
        saldo: -500,
        soort: 'TERUGKRIJGEN',
        saldoBedrag: 500,
      });
      return uitkomst;
    });

    const response = await api.verzoek('GET', '/prognoses/2026');

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    const { prognose } = response.body;
    expect(prognose.saldo).toEqual({ soort: 'TERUGKRIJGEN', bedrag: 500 });
    const rijen = prognose.opbouw;
    const saldo = rijen.at(-1);
    expect(saldo).toMatchObject({ code: 'SALDO', bedrag: -500 });
    const som = rijen.slice(0, -1).reduce((totaal, rij) => totaal + centen(rij.bedrag), 0);
    expect(som).toBe(centen(saldo.bedrag));
    expect(response.body.scenarios[0].saldo).toEqual({ soort: 'TERUGKRIJGEN', bedrag: 500 });
  });

  it('carries the trace with the texts of the contract example', async () => {
    const { api, lijfrenteId } = await bramNaWalkthrough();

    const { body } = await api.verzoek('GET', '/prognoses/2026');

    expectSpoorAlsVoorbeeld(body.spoor, metVerseLijfrente(voorbeelden.bram.spoor, lijfrenteId));
    expect(body.spoor.regelversie).toEqual({ beslissing: 'pa_prognose_2026', ...REGELVERSIE });
  });

  it('sends the input whose engine result is the fixture (the stored trace)', async () => {
    const { api, lijfrenteId } = await bramNaWalkthrough();

    await api.verzoek('GET', '/prognoses/2026');

    // The stored trace for the fresh id, its aliases numbered again (metVerseLijfrente).
    const opgeslagen = metVerseLijfrente(opgeslagenSpoor('bram'), lijfrenteId);
    expect(verzondenInvoer(api)).toEqual(invoerUitSpoor(opgeslagen.invoer));
  });

  it('never shows a payer id; the trace has aliases only', async () => {
    const { api } = await bramNaWalkthrough();

    const { body } = await api.verzoek('GET', '/prognoses/2026');

    expect(JSON.stringify(body)).not.toMatch(/LH-FICT|BURGER-b-/);
    const aliassen = body.spoor.invoer.filter((i) => i.gegeven === 'D09').map((i) => i.waarde);
    expect(aliassen.every((alias) => /^P\d+$/.test(alias))).toBe(true);
  });

  it('offers every source, the lijfrente included, with the default from the DMN', async () => {
    const { api, lijfrenteId } = await bramNaWalkthrough((uitkomst) => ({
      ...uitkomst,
      standaardInstantie: 'b-7m2x',
    }));

    const { body } = await api.verzoek('GET', '/prognoses/2026');

    expect(body.keuzeInstanties.map((k) => [k.bronId, k.standaard])).toEqual([
      ['b-3k9q', false],
      ['b-7m2x', true],
      ['b-p4tz', false],
      [lijfrenteId, false],
    ]);
  });
});

describe('GET /prognoses/2026 with an instantie', () => {
  // The decision names the instantie it used for B: the one it was given, or else its own
  // default (plan Task 17: `scenarioBInstantie ?? standaardInstantie`).
  const metGekozenInstantie = (uitkomst, variables) => {
    uitkomst.scenarios.B.instantie =
      JSON.parse(variables.context.value).scenarioBInstantie ?? uitkomst.standaardInstantie;
    return uitkomst;
  };

  it('without a choice sends no instantie and shows B for the default the DMN names', async () => {
    const { api } = await bramNaWalkthrough((uitkomst, variables) =>
      metGekozenInstantie({ ...uitkomst, standaardInstantie: 'b-7m2x' }, variables)
    );

    const response = await api.verzoek('GET', '/prognoses/2026');

    expect(response.status).toBe(200);
    const [variables] = api.client.evaluatePrognose.mock.calls.at(-1);
    expect(JSON.parse(variables.context.value).scenarioBInstantie).toBeNull();
    expect(response.body.scenarios[1].instantie).toBe('b-7m2x');
    expect(response.body.keuzeInstanties.find((k) => k.standaard).bronId).toBe('b-7m2x');
    // The trace records that no instantie was given, not a default the API chose.
    expect(
      response.body.spoor.invoer.find((i) => i.gegeven === 'scenarioBInstantie')
    ).toMatchObject({ waarde: null, bron: 'PA' });
  });

  it('passes the choice to the decision and shows B for it', async () => {
    const { api } = await bramNaWalkthrough(metGekozenInstantie);

    const response = await api.verzoek('GET', '/prognoses/2026', {
      query: { instantie: 'b-p4tz' },
    });

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    const [variables] = api.client.evaluatePrognose.mock.calls.at(-1);
    expect(JSON.parse(variables.context.value).scenarioBInstantie).toBe('b-p4tz');
    expect(response.body.scenarios[1].instantie).toBe('b-p4tz');
    // The default stays the DMN's.
    expect(response.body.keuzeInstanties.find((k) => k.standaard).bronId).toBe('b-3k9q');
  });

  it('accepts the lijfrente the citizen added', async () => {
    const { api, lijfrenteId } = await bramNaWalkthrough(metGekozenInstantie);

    const response = await api.verzoek('GET', '/prognoses/2026', {
      query: { instantie: lijfrenteId },
    });

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    expect(response.body.scenarios[1].instantie).toBe(lijfrenteId);
  });

  it('answers 404 for an instantie that is not a source of this tab', async () => {
    const api = maakApi();

    const response = await api.verzoek('GET', '/prognoses/2026', {
      query: { instantie: 'b-nope' },
    });

    expect(response.status).toBe(404);
    expectValidResponse('getPrognose', response);
    expect(response.body).toEqual(nietGevonden.instantie);
    expect(api.client.evaluatePrognose).not.toHaveBeenCalled();
  });

  it.each([['B-3K9Q'], ['b-3k9q-x'], [''], [['b-3k9q', 'b-7m2x']]])(
    'answers 400 for the malformed instantie %j',
    async (instantie) => {
      const api = maakApi();

      const response = await api.verzoek('GET', '/prognoses/2026', { query: { instantie } });

      expect(response.status).toBe(400);
      expectValidResponse('getPrognose', response);
      expect(response.body).toEqual(onleesbaar['aanvraag-niet-leesbaar']);
    }
  );
});

describe('GET /prognoses/2026 with a version of the rules', () => {
  // The result says which version was evaluated, by its parameter set, and for which payer.
  const perVersie = (uitkomst, variables, nummer) => {
    uitkomst.parameters.id = nummer;
    const { scenarioBInstantie } = JSON.parse(variables.context.value);
    if (scenarioBInstantie !== null) uitkomst.scenarios.B.instantie = scenarioBInstantie;
    return uitkomst;
  };
  const vraag = async (query) => {
    const { api } = await bramNaWalkthrough(perVersie);
    return { api, response: await api.verzoek('GET', '/prognoses/2026', { query }) };
  };

  it('calculates with the current version when none is asked for', async () => {
    const { response } = await vraag({});
    expect(response.body.spoor.parameterset.id).toBe('2026.2');
    expect(response.body.spoor.regelversie).toMatchObject({ nummer: '2026.2', huidig: true });
  });

  it('calculates with the version that is asked for, and says it is fictional', async () => {
    const { response } = await vraag({ regelversie: '2026.1' });
    expect(response.status).toBe(200);
    expect(response.body.spoor.parameterset.id).toBe('2026.1');
    expect(response.body.spoor.regelversie).toEqual({
      beslissing: 'pa_prognose_2026',
      ...EERDERE_REGELVERSIE,
    });
  });

  it('takes a payer for scenario B with it', async () => {
    const { response } = await vraag({ regelversie: '2026.1', instantie: 'b-7m2x' });
    expect(response.body.spoor.regelversie.nummer).toBe('2026.1');
    expect(response.body.scenarios[1].instantie).toBe('b-7m2x');
  });

  it.each([[''], ['2026'], ['2026.01'], ['2026.1 '], ['<script>'], [['2026.1', '2026.2']]])(
    'answers 400 for the malformed version %j',
    async (regelversie) => {
      const { api, response } = await vraag({ regelversie });
      expect(response.status).toBe(400);
      expect(response.body).toEqual(onleesbaar['aanvraag-niet-leesbaar']);
      expect(api.client.evaluatePrognose).not.toHaveBeenCalled();
    }
  );

  it('answers 404 for a version that is not published', async () => {
    const { api, response } = await vraag({ regelversie: '2025.9' });
    expect(response.status).toBe(404);
    expect(response.body).toEqual(nietGevonden.regelversie);
    expect(response.body.title).toBe('Deze versie van de rekenregels kennen we niet');
    expect(api.client.evaluatePrognose).not.toHaveBeenCalled();
  });

  it('answers 503, not 404, when the published versions cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const api = maakApi({ regelversies: onleesbareRegelversies() });
    const response = await api.verzoek('GET', '/prognoses/2026', {
      query: { regelversie: '2026.1' },
    });
    expect(response.status).toBe(503);
  });
});

describe('GET /prognoses/{belastingjaar} for another year', () => {
  it.each([['2025'], ['2027'], ['1']])('answers 404 for %s', async (jaar) => {
    const api = maakApi();

    const response = await api.verzoek('GET', `/prognoses/${jaar}`);

    expect(response.status).toBe(404);
    expectValidResponse('getPrognose', response);
    expect(response.body).toEqual(nietGevonden.belastingjaar);
    expect(response.body.title).toBe('Voor dit jaar kunnen we nog geen prognose maken.');
    expect(api.client.evaluatePrognose).not.toHaveBeenCalled();
  });

  it.each([['abc'], ['2026.0'], ['-2026'], ['2026x'], ['02026']])(
    'answers 400 for the year %s, which is not an integer',
    async (jaar) => {
      const api = maakApi();

      const response = await api.verzoek('GET', `/prognoses/${jaar}`);

      expect(response.status).toBe(400);
      expectValidResponse('getPrognose', response);
      expect(response.body).toEqual(onleesbaar['aanvraag-niet-leesbaar']);
    }
  );
});

describe('GET /prognoses/2026 for lh-ontbreekt (NIET_BEREKENBAAR)', () => {
  const vraag = async () => {
    const api = maakApi({ uitkomst: () => fixture('lh-ontbreekt') });
    return api.verzoek('GET', '/prognoses/2026', { scenario: 'lh-ontbreekt' });
  };

  it('equals the contract example, without a forecast', async () => {
    const response = await vraag();

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    expect(zonderSpoor(response.body)).toEqual(zonderSpoor(voorbeelden['lh-ontbreekt']));
    expect(response.body).not.toHaveProperty('prognose');
  });

  it('names what is missing at Metabo', async () => {
    const { body } = await vraag();

    expect(body.status.ontbrekend).toEqual([
      {
        code: 'D14',
        bronId: 'b-7m2x',
        tekst: 'Metabo BV heeft niet doorgegeven hoeveel loonheffing is ingehouden.',
      },
    ]);
  });

  it('shows no amount in the explanation or the scenarios', async () => {
    const { body } = await vraag();

    for (const deel of [body.uitleg, body.scenarios]) {
      expect(JSON.stringify(deel)).not.toContain('€');
      const getallen_ = getallen(deel).filter(([pad]) => !pad.endsWith('.termijnen'));
      expect(getallen_).toEqual([]);
    }
    expect(body.inkomen).not.toHaveProperty('totaalBruto');
    expect(body.inkomen).not.toHaveProperty('verzamelinkomen');
  });

  it('carries the trace of the contract example', async () => {
    const { body } = await vraag();

    expectSpoorAlsVoorbeeld(body.spoor, voorbeelden['lh-ontbreekt'].spoor);
    // No amount in a rule's text either.
    for (const rij of body.spoor.tussenresultaten) expect(rij.uitkomstTekst).not.toContain('€');
  });

  // Owner, 10 December 2026: no calculated amount anywhere. The numbers left are the year,
  // the decision version, the inputs and parameters as received, the income the sources
  // delivered, the first bracket's limit (a parameter F02 chooses), the box and the count.
  it('has no calculated amount anywhere: the trace leaves out the rows F04 to F10', async () => {
    const { body } = await vraag();

    expect(body.spoor.tussenresultaten.map((r) => r.regel)).toEqual([
      'F01',
      'F02',
      'F03',
      'F11',
      'F12',
    ]);
    const rij = (regel) => body.spoor.tussenresultaten.findIndex((r) => r.regel === regel);
    const toegestaan = [
      /^\.belastingjaar$/,
      /^\.inkomen\.perBron\.\d+\.(alOntvangen|nogVerwacht|heelJaar)$/,
      /^\.spoor\.belastingjaar$/,
      /^\.spoor\.regelversie\.versie$/,
      /^\.spoor\.parameterset\.waarden\.\d+\.waarde$/,
      /^\.spoor\.invoer\.\d+\.waarde$/,
      new RegExp(`^\\.spoor\\.tussenresultaten\\.${rij('F02')}\\.uitkomst\\.eersteSchijfGrens$`),
      new RegExp(`^\\.spoor\\.tussenresultaten\\.${rij('F03')}\\.uitkomst\\.bronnen\\.\\d+\\.box$`),
      new RegExp(`^\\.spoor\\.tussenresultaten\\.${rij('F11')}\\.uitkomst\\.aantalJa$`),
    ];
    const berekend = getallen(body).filter(([pad]) => !toegestaan.some((p) => p.test(pad)));
    expect(berekend).toEqual([]);
  });

  it('sends the input whose engine result is the fixture (the stored trace)', async () => {
    const api = maakApi({ uitkomst: () => fixture('lh-ontbreekt') });

    await api.verzoek('GET', '/prognoses/2026', { scenario: 'lh-ontbreekt' });

    expect(verzondenInvoer(api)).toEqual(invoerUitSpoor(opgeslagenSpoor('lh-ontbreekt').invoer));
  });
});

// D22 missing: INDICATIEF, D22 named, left out of the balance and passed on as null (owner,
// 10 December 2026; contract 1.1.0).
const zonderD22 = (uitkomst) => {
  for (const code of ['A', 'B']) uitkomst.scenarios[code].voorlopigeAanslag = null;
  uitkomst.F12.ontbrekend.push({ code: 'D22' });
  // As the decision gives it: the request action before the last one.
  uitkomst.acties.splice(-1, 0, 'vraag-ontbrekende-gegevens-op');
  return uitkomst;
};

describe('GET /prognoses/2026 without the provisional assessment (D22)', () => {
  it('equals the contract example: 200, INDICATIEF, D22 named, its row null', async () => {
    const { api, lijfrenteId } = await bramNaWalkthrough(zonderD22);

    const response = await api.verzoek('GET', '/prognoses/2026');

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    const voorbeeld = metId(voorbeelden['voorlopige-aanslag-onbekend'], lijfrenteId);
    expect(zonderSpoor(response.body)).toEqual(zonderSpoor(voorbeeld));
    const { body } = response;
    expect(body.status.code).toBe('INDICATIEF');
    expect(body.status.ontbrekend.map((o) => o.code)).toEqual(['D22']);
    const rij = body.prognose.opbouw.find((r) => r.code === 'VOORLOPIGE_AANSLAG');
    // Never 0, and no row computed from it.
    expect(rij.bedrag).toBeNull();
    expect(body.prognose.saldo).toEqual({ soort: 'BIJBETALEN', bedrag: 10635.49 });
    expect(body.acties.map((a) => a.type)).toContain('vraag-ontbrekende-gegevens-op');
  });
});

describe('GET /prognoses/2026: the request for missing data (review ruling I1)', () => {
  const vraag = async (ontbrekend) => {
    const uitkomst = fixture('lh-ontbreekt');
    uitkomst.F12.ontbrekend = ontbrekend;
    const api = maakApi({ uitkomst: () => uitkomst });
    const response = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lh-ontbreekt' });
    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    return response.body.acties.find((a) => a.type === 'vraag-ontbrekende-gegevens-op');
  };

  it('keeps the spec text for withheld loonheffing at a payer', async () => {
    const actie = await vraag([{ code: 'D14', bronId: 'b-7m2x' }]);
    expect(actie.tekst).toBe(
      'Vraag Metabo BV om een uitkeringsspecificatie. Daar staat op hoeveel loonheffing is ingehouden. Bereken daarna opnieuw.'
    );
  });

  it('answers 200 for a mixed list (D17 and D14 at Metabo), the person item not a payer', async () => {
    const actie = await vraag([{ code: 'D14', bronId: 'b-7m2x' }, { code: 'D17' }]);
    expect(actie.tekst).toContain('Vraag Metabo BV om een uitkeringsspecificatie.');
    expect(actie.tekst).toContain('Er ontbreken ook gegevens over u.');
  });

  it('answers 200 with only items about the person, naming no payer', async () => {
    const actie = await vraag([{ code: 'D02' }, { code: 'D04' }]);
    expect(actie.tekst).not.toContain('uitkeringsspecificatie');
    expect(actie.tekst).toContain('Er ontbreken gegevens over u.');
  });

  it('does not speak of loonheffing for another item at a payer', async () => {
    const actie = await vraag([{ code: 'D12', bronId: 'b-7m2x' }]);
    expect(actie.tekst).not.toContain('loonheffing');
  });
});

describe('GET /prognoses/2026 under NIET_BEREKENBAAR without a yearly amount (review M2)', () => {
  it('lists the source without heelJaar, never 0, and answers 200', async () => {
    const uitkomst = fixture('lh-ontbreekt');
    uitkomst.F04.bronnen[1].heelJaar = null;
    uitkomst.F12.ontbrekend = [{ code: 'D12', bronId: 'b-7m2x' }];
    const api = maakApi({ uitkomst: () => uitkomst });

    const response = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lh-ontbreekt' });

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    const metabo = response.body.inkomen.perBron.find((b) => b.bronId === 'b-7m2x');
    expect(metabo).not.toHaveProperty('heelJaar');
    expect(metabo.naam).toBe('Pensioen — Metabo BV');
  });
});

describe('GET /prognoses/2026 after a lijfrente of which nothing is received yet (review I3)', () => {
  // As the review reproduced it: Bram adds a lijfrente of € 5.000 a year, nothing received
  // and nothing withheld yet. The fixture is the engine's result for that input.
  const NIETS_ONTVANGEN = {
    ...WALKTHROUGH,
    alOntvangen: '0',
    ingehoudenLh: '0',
    ingehoudenZvw: '0',
  };

  const metLijfrente = async () => {
    let lijfrenteId = LIJFRENTE;
    const api = maakApi({ uitkomst: () => fixture('lijfrente-niets-ontvangen', lijfrenteId) });
    const toegevoegd = await api.verzoek('POST', '/inkomsten', { body: NIETS_ONTVANGEN });
    expect(toegevoegd.status).toBe(201);
    lijfrenteId = toegevoegd.body.id;
    return { api, lijfrenteId };
  };

  it('answers 200 NIET_BEREKENBAAR, naming D14 at the lijfrente and asking for it', async () => {
    const { api, lijfrenteId } = await metLijfrente();

    const response = await api.verzoek('GET', '/prognoses/2026');

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    const { body } = response;
    expect(body.status).toEqual({
      code: 'NIET_BEREKENBAAR',
      redenen: [],
      ontbrekend: [
        {
          code: 'D14',
          bronId: lijfrenteId,
          tekst: 'Verzekeraar Zekerheid heeft niet doorgegeven hoeveel loonheffing is ingehouden.',
        },
      ],
    });
    expect(body).not.toHaveProperty('prognose');
    expect(body.acties.map((a) => a.type)).toEqual([
      'vraag-ontbrekende-gegevens-op',
      'bereken-later-opnieuw',
    ]);
    expect(body.acties[0].tekst).toBe(
      'Vraag Verzekeraar Zekerheid om een uitkeringsspecificatie. Daar staat op hoeveel loonheffing is ingehouden. Bereken daarna opnieuw.'
    );
  });

  it('sends the lijfrente as entered: nothing received, all of it still expected', async () => {
    const { api, lijfrenteId } = await metLijfrente();

    await api.verzoek('GET', '/prognoses/2026');

    expect(verzondenInvoer(api).bronnen.find((b) => b.bronId === lijfrenteId)).toMatchObject({
      herkomst: 'BURGER',
      brutoGerealiseerd: 0,
      brutoVerwacht: 5000,
      ingehoudenLh: 0,
      ingehoudenZvw: 0,
      verwachtLh: null,
    });
  });
});

describe('GET /prognoses/2026 without an income source (review M5)', () => {
  it('answers 200 with D05 when the decision names no default, never 503', async () => {
    // The decision's answer when it has no source at all (api/test/dmn/status.test.js): no
    // default for B, D05 missing. The mock always has sources, so the result is set here.
    const uitkomst = fixture('lh-ontbreekt');
    uitkomst.standaardInstantie = null;
    uitkomst.scenarios.B.instantie = null;
    uitkomst.F12.ontbrekend = [{ code: 'D05' }];
    const api = maakApi({ uitkomst: () => uitkomst });

    const response = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lh-ontbreekt' });

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    expect(response.body.status.ontbrekend).toEqual([
      { code: 'D05', tekst: 'We hebben geen inkomsten van u gevonden.' },
    ]);
    expect(response.body.keuzeInstanties.some((k) => k.standaard)).toBe(false);
    expect(response.body.scenarios[1]).not.toHaveProperty('instantie');
  });
});

describe('GET /prognoses/2026 for lhk-een', () => {
  it('gives the balance of 3852.54 and no signal', async () => {
    const api = maakApi({ uitkomst: () => fixture('lhk-een') });

    const response = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lhk-een' });

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    const { body } = response;
    expect(body.prognose.saldo).toEqual({ soort: 'BIJBETALEN', bedrag: 3852.54 });
    expect(body.prognose.signaal).toEqual({ meervoudigeLoonheffingskorting: false });
    // Scenario A has its text only with the signal.
    expect(body.scenarios[0]).not.toHaveProperty('tekst');
    expect(body.acties.map((a) => a.type)).toEqual([
      'overweeg-voorlopige-aanslag',
      'bereken-later-opnieuw',
    ]);
    expect(body.inkomen.perBron.map((b) => b.heelJaar)).toEqual([12000, 23000, 20000]);
  });

  it('sends the input whose engine result is the fixture (the stored trace)', async () => {
    const api = maakApi({ uitkomst: () => fixture('lhk-een') });

    await api.verzoek('GET', '/prognoses/2026', { scenario: 'lhk-een' });

    expect(verzondenInvoer(api)).toEqual(invoerUitSpoor(opgeslagenSpoor('lhk-een').invoer));
  });

  it('B at the SVB, where the credit already is: GEEN, 0, with its text (review I1)', async () => {
    const api = maakApi({ uitkomst: () => fixture('lhk-een') });

    const { body } = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lhk-een' });

    expect(body.scenarios[1]).toMatchObject({
      instantie: 'b-3k9q',
      tekst: 'Er wordt per maand niet meer en niet minder ingehouden.',
      extraInhoudingPerMaand: 0,
      extraInhoudingSoort: 'GEEN',
      extraInhoudingBedrag: 0,
    });
  });

  it('B at Metabo: less is withheld, MINDER 136.81, never a negative amount in the text (review I1)', async () => {
    // The decision's B for lhk-een at Metabo (api/test/dmn/scenarios.test.js).
    const uitkomst = fixture('lhk-een');
    Object.assign(uitkomst.scenarios.B, {
      instantie: 'b-7m2x',
      extraInhoudingPerMaand: -136.81,
      extraInhoudingSoort: 'MINDER',
      extraInhoudingBedrag: 136.81,
    });
    const api = maakApi({ uitkomst: () => uitkomst });

    const response = await api.verzoek('GET', '/prognoses/2026', {
      scenario: 'lhk-een',
      query: { instantie: 'b-7m2x' },
    });

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    expect(response.body.scenarios[1]).toMatchObject({
      instantie: 'b-7m2x',
      tekst: 'Vanaf september wordt er per maand € 136,81 minder ingehouden.',
      extraInhoudingPerMaand: -136.81,
      extraInhoudingSoort: 'MINDER',
      extraInhoudingBedrag: 136.81,
    });
    expect(response.body.scenarios[1].tekst).not.toContain('-');
  });

  it('lists per source only what F04 counted after deduplication', async () => {
    const uitkomst = fixture('lhk-een');
    uitkomst.F04.bronnen = uitkomst.F04.bronnen.filter((b) => b.bronId !== 'b-p4tz');
    const api = maakApi({ uitkomst: () => uitkomst });

    const { body } = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lhk-een' });

    expect(body.inkomen.perBron.map((b) => b.bronId)).toEqual(['b-3k9q', 'b-7m2x']);
    // The totals are the DMN's, never summed here.
    expect(body.inkomen.totaalBruto).toBe(uitkomst.F04.totaalBruto);
  });
});

// Task 30a, contract 1.3.0: every input carries its unit, and a coded value its words from
// mock/teksten.js; the value itself stays as the decision received it.
describe('GET /prognoses/2026: the trace inputs in words', () => {
  const invoerVan = (body, gegeven, bronId) =>
    body.spoor.invoer.find((i) => i.gegeven === gegeven && i.bronId === bronId);

  it('gives every input a unit, as the contract requires', async () => {
    const { api } = await bramNaWalkthrough();

    const response = await api.verzoek('GET', '/prognoses/2026');

    expectValidResponse('getPrognose', response);
    for (const item of response.body.spoor.invoer) expect(item.eenheid, item.gegeven).toBeTruthy();
    expect(invoerVan(response.body, 'D11', 'b-7m2x')).toMatchObject({
      waarde: 13850,
      eenheid: 'EURO',
    });
    expect(invoerVan(response.body, 'D11', 'b-7m2x')).not.toHaveProperty('waardeTekst');
  });

  it('writes the kind of income, the LHK status and the payer in words', async () => {
    const { api, lijfrenteId } = await bramNaWalkthrough();

    const { body } = await api.verzoek('GET', '/prognoses/2026');

    expect(invoerVan(body, 'D06', 'b-3k9q')).toMatchObject({ waarde: 'AOW', waardeTekst: 'AOW' });
    expect(invoerVan(body, 'D06', 'b-7m2x')).toMatchObject({
      waarde: 'PENSIOEN',
      waardeTekst: 'Pensioen',
    });
    expect(invoerVan(body, 'D06', lijfrenteId)).toMatchObject({
      waarde: 'LIJFRENTE',
      waardeTekst: 'Lijfrente',
    });
    expect(invoerVan(body, 'D10', 'b-7m2x')).toMatchObject({ waarde: 'JA', waardeTekst: 'Ja' });
    expect(invoerVan(body, 'D10', lijfrenteId)).toMatchObject({
      waarde: 'NEE',
      waardeTekst: 'Nee',
    });
    // The payer's alias stays the alias (its number follows the lijfrente's fresh id); its words
    // are the payer's name.
    expect(invoerVan(body, 'D09', 'b-7m2x')).toMatchObject({
      waarde: expect.stringMatching(/^P\d+$/),
      waardeTekst: 'Metabo BV',
    });
    expect(invoerVan(body, 'D09', lijfrenteId).waardeTekst).toBe('Verzekeraar Zekerheid');
  });

  it('writes ONBEKEND in words, and keeps it apart from a missing value', async () => {
    const api = maakApi({ uitkomst: () => fixture('lhk-onbekend') });

    const { body } = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lhk-onbekend' });

    expect(invoerVan(body, 'D10', 'b-p4tz')).toMatchObject({
      waarde: 'ONBEKEND',
      waardeTekst: 'Onbekend',
    });
  });

  it('says no instance was chosen, rather than that it is not known (review M1)', async () => {
    const { api } = await bramNaWalkthrough();

    const { body } = await api.verzoek('GET', '/prognoses/2026');

    expect(invoerVan(body, 'scenarioBInstantie')).toMatchObject({
      waarde: null,
      eenheid: 'CODE',
      waardeTekst: 'Niet gekozen',
    });
  });

  // Owner, 11 December 2026 (Task 30a, I1): an empty end date is an open-ended relation; the
  // decision counts it to the end of the year and never names it missing.
  it('says an empty end date means none, and keeps the value null', async () => {
    const { api, lijfrenteId } = await bramNaWalkthrough();

    const { body } = await api.verzoek('GET', '/prognoses/2026');

    for (const bronId of ['b-3k9q', 'b-7m2x', 'b-p4tz', lijfrenteId]) {
      expect(invoerVan(body, 'D08', bronId)).toMatchObject({
        waarde: null,
        eenheid: 'DATUM',
        waardeTekst: 'Geen einddatum',
      });
    }
  });

  it('names a chosen instance by its source', async () => {
    const { api } = await bramNaWalkthrough();

    const { body } = await api.verzoek('GET', '/prognoses/2026', {
      query: { instantie: 'b-p4tz' },
    });

    expect(invoerVan(body, 'scenarioBInstantie')).toMatchObject({
      waarde: 'b-p4tz',
      waardeTekst: 'Pensioen — Recycle Steel BV',
    });
  });

  it('leaves a missing value missing: no words, never 0', async () => {
    const api = maakApi({ uitkomst: () => fixture('lh-ontbreekt') });

    const { body } = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lh-ontbreekt' });

    const d14 = invoerVan(body, 'D14', 'b-7m2x');
    expect(d14).toMatchObject({ waarde: null, eenheid: 'EURO' });
    expect(d14).not.toHaveProperty('waardeTekst');
  });
});

// The spec gives no balance for lhk-onbekend; its fixture is the engine's output (Task 18):
// A 8740.29, B at the SVB 7642.53 with 274.44 extra a month, Recycle Steel not counted.
describe('GET /prognoses/2026 for lhk-onbekend', () => {
  it('equals the contract example, with its trace (R21, review M2)', async () => {
    const api = maakApi({ uitkomst: () => fixture('lhk-onbekend') });

    const response = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lhk-onbekend' });

    expect(response.status).toBe(200);
    const voorbeeld = voorbeelden['lhk-onbekend'];
    expect(zonderSpoor(response.body)).toEqual(zonderSpoor(voorbeeld));
    // The example's trace has the API tests' decision version (REGELVERSIE); the response's
    // trace is made with it too.
    expectSpoorAlsVoorbeeld(response.body.spoor, voorbeeld.spoor);
  });

  it('gives the engine’s balances, Recycle Steel left out of B', async () => {
    const api = maakApi({ uitkomst: () => fixture('lhk-onbekend') });

    const { body } = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lhk-onbekend' });

    expect(body.prognose.saldo).toEqual({ soort: 'BIJBETALEN', bedrag: 8740.29 });
    expect(body.scenarios[1]).toMatchObject({
      instantie: 'b-3k9q',
      extraInhoudingPerMaand: 274.44,
      saldo: { soort: 'BIJBETALEN', bedrag: 7642.53 },
    });
  });

  it('sends the input whose engine result is the fixture (the stored trace)', async () => {
    const api = maakApi({ uitkomst: () => fixture('lhk-onbekend') });

    await api.verzoek('GET', '/prognoses/2026', { scenario: 'lhk-onbekend' });

    expect(verzondenInvoer(api)).toEqual(invoerUitSpoor(opgeslagenSpoor('lhk-onbekend').invoer));
  });

  it('names Recycle Steel in the reason, the scenario and the signal count', async () => {
    const api = maakApi({ uitkomst: () => fixture('lhk-onbekend') });

    const response = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lhk-onbekend' });

    expect(response.status).toBe(200);
    expectValidResponse('getPrognose', response);
    const { body } = response;
    expect(body.status.code).toBe('INDICATIEF');
    expect(body.status.redenen).toContainEqual({
      code: 'LHK_ONBEKEND',
      bronId: 'b-p4tz',
      tekst: 'Bij Recycle Steel BV weten we niet of de loonheffingskorting aanstaat.',
    });
    expect(body.scenarios[1].nietMeegerekend).toEqual([
      {
        code: 'LHK_ONBEKEND',
        bronId: 'b-p4tz',
        tekst:
          'Bij Recycle Steel BV weten we niet of de korting nu aanstaat. Het effect daar is niet meegerekend.',
      },
    ]);
    expect(body.prognose.signaal).toEqual({
      meervoudigeLoonheffingskorting: true,
      tekst:
        'De loonheffingskorting staat bij 2 instanties aan. Daardoor is er dit jaar te weinig ingehouden.',
      aanvulling:
        'Bij Recycle Steel BV weten we het niet. Misschien staat de korting daar ook aan.',
    });
    expect(body.acties[0].tekst).toContain('staat bij SVB en Metabo BV aan');
    expect(body.keuzeInstanties.map((k) => k.bronId)).toEqual(['b-3k9q', 'b-7m2x', 'b-p4tz']);
  });

  it('never passes on a part of the result it does not map', async () => {
    const uitkomst = fixture('lhk-onbekend');
    uitkomst._toelichting = 'Een onderdeel dat de API niet kent.';
    const api = maakApi({ uitkomst: () => uitkomst });

    const { body } = await api.verzoek('GET', '/prognoses/2026', { scenario: 'lhk-onbekend' });

    expect(JSON.stringify(body)).not.toContain('_toelichting');
    expect(JSON.stringify(body)).not.toContain(uitkomst._toelichting);
  });
});

describe('GET /prognoses/2026 without a usable decision', () => {
  const verwacht503 = async (api) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const response = await api.verzoek('GET', '/prognoses/2026');
    expect(response.status).toBe(503);
    expectValidResponse('getPrognose', response);
    expect(response.body).toEqual(nietBeschikbaar.operaton);
    return response;
  };
  // Bram after the walkthrough, so the unchanged fixture is usable (the control case) and
  // each case tests only its own change.
  const bramMet = async (wijzig) => {
    const { api } = await bramNaWalkthrough((uitkomst) => {
      wijzig(uitkomst);
      return uitkomst;
    });
    return api;
  };

  it('answers 200 for the unchanged fixture in the same set-up (control)', async () => {
    const api = await bramMet(() => {});

    const response = await api.verzoek('GET', '/prognoses/2026');

    expect(response.status).toBe(200);
  });

  it('answers 503 when the rule engine cannot be reached', async () => {
    const { body } = await verwacht503(maakApi({ fout: onbereikbaar() }));

    expect(body.title).toBe('De berekening is nu niet beschikbaar');
    expect(body.burgerActie).toBe('Probeer het over een paar minuten opnieuw.');
  });

  it('answers 503 when the network fails', async () => {
    await verwacht503(maakApi({ netwerkfout: true }));
  });

  it('answers 503 when the published versions cannot be read', async () => {
    await verwacht503(maakApi({ regelversies: onleesbareRegelversies() }));
  });

  it.each([
    ['an unknown reason', (u) => u.F12.redenen.push({ code: 'IETS_NIEUWS' })],
    ['an unknown missing item', (u) => u.F12.ontbrekend.push({ code: 'D99', bronId: 'b-3k9q' })],
    ['an unknown status', (u) => (u.F12.status = 'MISSCHIEN')],
    ['an unknown action', (u) => u.acties.push('bel-de-minister')],
    ['a prototype key as action', (u) => u.acties.push('toString')],
    [
      'an unknown parameter',
      (u) => u.parameters.waarden.push({ ...u.parameters.waarden[0], code: 'nieuw' }),
    ],
    ['no F11', (u) => (u.F11 = null)],
    ['F03 without its flag alleBox1', (u) => delete u.F03.alleBox1],
    ['no F04', (u) => (u.F04 = null)],
    ['a missing balance', (u) => (u.scenarios.A.saldo = null)],
    ['a missing balance amount', (u) => (u.scenarios.A.saldoBedrag = null)],
    ['a missing total withholding', (u) => (u.scenarios.A.ingehouden = null)],
    ['a missing gross total', (u) => (u.F04.totaalBruto = null)],
    ['a missing heelJaar', (u) => (u.F04.bronnen[0].heelJaar = null)],
    ['a heelJaar for an unknown source', (u) => (u.F04.bronnen[0].bronId = 'b-zzzz')],
    ['a default that is not a source', (u) => (u.standaardInstantie = 'b-zzzz')],
    // Only under NIET_BEREKENBAAR may the decision name no default (review M5).
    ['no default in a forecast', (u) => (u.standaardInstantie = null)],
    ['an unknown kind of extra withholding', (u) => (u.scenarios.B.extraInhoudingSoort = 'VEEL')],
    ['a missing kind of extra withholding', (u) => (u.scenarios.B.extraInhoudingSoort = null)],
    ['a missing extra withholding amount', (u) => (u.scenarios.B.extraInhoudingBedrag = null)],
    [
      'a reason about an unknown source',
      (u) => u.F12.redenen.push({ code: 'LHK_ONBEKEND', bronId: 'b-zzzz' }),
    ],
    ['F11.ja with an unknown source', (u) => (u.F11.ja = ['b-zzzz'])],
    // Missing is never "none": a missing list is not read as no payer left out.
    ['scenario B without its list nietMeegerekend', (u) => delete u.scenarios.B.nietMeegerekend],
    ['a null F12 reason', (u) => u.F12.redenen.push(null)],
    ['a null F12 missing item', (u) => u.F12.ontbrekend.push(null)],
    ['a null parameter source', (u) => u.parameters.waarden[0].bronnen.push(null)],
  ])('answers 503 for %s, never a zero or a guess', async (_, wijzig) => {
    await verwacht503(await bramMet(wijzig));
  });
});

// Task 32, contract 1.4.0: screen 8's way back to the start is the action's own link, so the
// page shows it as any other action's link and chooses nothing by type.
describe('GET /prognoses/2026: the action bereken-later-opnieuw', () => {
  // Bram's forecast needs his lijfrente (the walkthrough); the others are scenarios as they are.
  const vraag = async (naam) => {
    if (naam === 'bram') return (await bramNaWalkthrough()).api.verzoek('GET', '/prognoses/2026');
    const api = maakApi({ uitkomst: () => fixture(naam) });
    return api.verzoek('GET', '/prognoses/2026', { scenario: naam });
  };

  it.each([['bram'], ['lhk-een'], ['lhk-onbekend'], ['lh-ontbreekt']])(
    'carries the link back to the start for %s',
    async (naam) => {
      const response = await vraag(naam);

      expect(response.status).toBe(200);
      expectValidResponse('getPrognose', response);
      expect(response.body.acties.at(-1)).toEqual({
        type: 'bereken-later-opnieuw',
        titel: 'Bereken later opnieuw',
        tekst:
          'Nieuwe brongegevens kunnen uw prognose veranderen. Kom terug als u een nieuwe uitkeringsspecificatie krijgt.',
        linkTekst: 'Terug naar het begin',
        href: '/',
      });
    }
  );
});
