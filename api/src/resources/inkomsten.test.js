import { describe, expect, it } from 'vitest';

import { maakApi, SESSIE, WALKTHROUGH } from '../../test/api.js';
import { examplesFor, expectValidResponse } from '../../test/contract.js';
import { verzamelGegevens } from '../sources/gegevens.js';

const lijst = examplesFor('listInkomsten', 200);
const nieuw = examplesFor('addInkomsten', 201);
const fouten = examplesFor('addInkomsten', 400);

// The decision inputs back from the Operaton variables (each a JSON string).
const toInvoerVan = (variabelen) =>
  Object.fromEntries(Object.entries(variabelen).map(([naam, v]) => [naam, JSON.parse(v.value)]));

const voegToe = (api, body, opties = {}) => api.verzoek('POST', '/inkomsten', { body, ...opties });

describe('GET /inkomsten', () => {
  it('lists Bram’s three sources at € 50.000 with the action to add one', async () => {
    const api = maakApi();

    const response = await api.verzoek('GET', '/inkomsten');

    expect(response.status).toBe(200);
    expectValidResponse('listInkomsten', response);
    expect(response.body).toEqual(lijst.bram);
    expect(response.body.bronnen.map((b) => b.validatiestatus)).toEqual([
      'ACTUEEL',
      'ACTUEEL',
      'ACTUEEL',
    ]);
    expect(response.body.totaalBruto).toBe(50000);
    expect(response.body.acties.map((a) => a.type)).toEqual(['inkomsten-toevoegen']);
  });

  it('names the missing loonheffing at Metabo BV for lh-ontbreekt', async () => {
    const api = maakApi();

    const response = await api.verzoek('GET', '/inkomsten', { scenario: 'lh-ontbreekt' });

    expect(response.status).toBe(200);
    expectValidResponse('listInkomsten', response);
    expect(response.body).toEqual(lijst['lh-ontbreekt']);
    const metabo = response.body.bronnen[1];
    expect(metabo.validatiestatus).toBe('ONVOLLEDIG');
    expect(metabo).not.toHaveProperty('ingehoudenLh');
    expect(metabo.ontbrekend[0].tekst).toBe('Ingehouden loonheffing ontbreekt.');
  });

  it('does not need the rule engine', async () => {
    const api = maakApi();

    await api.verzoek('GET', '/inkomsten');

    expect(api.client.evaluatePrognose).not.toHaveBeenCalled();
  });

  it('never shows a payer id', async () => {
    const api = maakApi();
    await voegToe(api, WALKTHROUGH);

    const response = await api.verzoek('GET', '/inkomsten');

    expect(JSON.stringify(response.body)).not.toMatch(/LH-FICT|BURGER-|inhoudingsplichtige/);
  });
});

describe('POST /inkomsten', () => {
  it('gives Bram’s lijfrente a start date (D07), no end date and no special payments', async () => {
    const api = maakApi();
    const { body: lijfrente } = await voegToe(api, WALKTHROUGH);

    const { bronnen, herkomst } = await verzamelGegevens('bram', api.store.lees(SESSIE, 'bram'));

    const bron = bronnen.find((b) => b.bronId === lijfrente.id);
    expect(bron).toMatchObject({
      ingangsdatum: '2026-01-01',
      einddatum: null,
      bijzondereUitkeringen: 0,
      brutoGerealiseerd: 3350,
      brutoVerwacht: 1650,
      ingehoudenLh: 598,
      ingehoudenZvw: 162.48,
      lhkStatus: 'NEE',
      herkomst: 'BURGER',
    });
    expect(herkomst[`bronnen[${lijfrente.id}].ingangsdatum`]).toMatchObject({
      waarde: '2026-01-01',
      herkomst: 'BURGER',
    });
  });

  it('sends the lijfrente’s start date to the decision', async () => {
    const api = maakApi();
    await voegToe(api, WALKTHROUGH);

    await api.verzoek('GET', '/loonheffingskorting');

    const { bronnen } = toInvoerVan(api.client.evaluatePrognose.mock.calls[0][0]);
    expect(bronnen.find((b) => b.type === 'LIJFRENTE').ingangsdatum).toBe('2026-01-01');
  });

  it('adds Bram’s lijfrente and answers 201 with the new source', async () => {
    const api = maakApi();

    const response = await voegToe(api, WALKTHROUGH);

    expect(response.status).toBe(201);
    expectValidResponse('addInkomsten', response);
    expect(response.body.id).toMatch(/^b-[0-9a-z]{4}$/);
    expect(response.body).toEqual({ ...nieuw.lijfrente, id: response.body.id });
  });

  it('lists four sources at € 55.000 after the walkthrough, the lijfrente DOOR_U_OPGEGEVEN', async () => {
    const api = maakApi();
    const { body: lijfrente } = await voegToe(api, WALKTHROUGH);
    await api.verzoek('POST', '/inkomsten/bevestiging');

    const response = await api.verzoek('GET', '/inkomsten');

    expect(response.status).toBe(200);
    expectValidResponse('listInkomsten', response);
    const verwacht = lijst['bram-met-lijfrente'];
    expect(response.body).toEqual({
      ...verwacht,
      bronnen: verwacht.bronnen.map((b) => (b.id === 'b-9fwd' ? { ...b, id: lijfrente.id } : b)),
    });
    expect(response.body.bronnen).toHaveLength(4);
    expect(response.body.bronnen[3].validatiestatus).toBe('DOOR_U_OPGEGEVEN');
    expect(response.body.totaalBruto).toBe(55000);
  });

  it.each([
    ['5000', 5000],
    ['5000,50', 5000.5],
    ['5.000,50', 5000.5],
    ['€ 5.000', 5000],
    [' €5.000 ', 5000],
  ])('reads the gross amount %j as typed: %d', async (brutoJaar, heelJaar) => {
    const api = maakApi();

    const response = await voegToe(api, { ...WALKTHROUGH, brutoJaar });

    expect(response.status).toBe(201);
    expectValidResponse('addInkomsten', response);
    expect(response.body.heelJaar).toBe(heelJaar);
    expect(response.body.nogVerwacht).toBe(heelJaar - 3350);
  });

  it('computes what is still expected without floating-point noise', async () => {
    const api = maakApi();

    const response = await voegToe(api, { ...WALKTHROUGH, brutoJaar: '0,3', alOntvangen: '0,1' });

    expect(response.status).toBe(201);
    expectValidResponse('addInkomsten', response);
    expect(response.body.nogVerwacht).toBe(0.2);
  });

  it.each([
    ['JA', 'JA'],
    ['NEE', 'NEE'],
    ['ONBEKEND', 'ONBEKEND'],
  ])('keeps the lhkStatus %s', async (lhkStatus, verwacht) => {
    const api = maakApi();
    await voegToe(api, { ...WALKTHROUGH, lhkStatus });

    const response = await api.verzoek('GET', '/loonheffingskorting');

    expectValidResponse('listLoonheffingskorting', response);
    const { body } = response;
    expect(body.rijen[3].status).toBe(verwacht);
    expect(body.rijen[3].herkomst).toBe('BURGER');
  });

  it('answers 400 with the contract’s messages for an empty gross amount and an unreadable one', async () => {
    const api = maakApi();

    const response = await voegToe(api, { ...WALKTHROUGH, brutoJaar: '', ingehoudenZvw: 'abc' });

    expect(response.status).toBe(400);
    expectValidResponse('addInkomsten', response);
    expect(response.body).toEqual(fouten.velden);
  });

  it('answers 400 when more was received than the amount for all of 2026', async () => {
    const api = maakApi();

    const response = await voegToe(api, { ...WALKTHROUGH, brutoJaar: '3000', alOntvangen: '3350' });

    expect(response.status).toBe(400);
    expectValidResponse('addInkomsten', response);
    expect(response.body).toEqual(fouten['te-veel-ontvangen']);
  });

  const geenBedrag = "Vul een bedrag in euro's in, bijvoorbeeld 5000 of 5000,50.";

  it.each([
    ['an empty name', { naam: '' }, 'naam', 'Vul de naam van de uitvoerder in.'],
    ['a name of spaces', { naam: '   ' }, 'naam', 'Vul de naam van de uitvoerder in.'],
    ['a missing gross amount', { brutoJaar: undefined }, 'brutoJaar', 'Vul het bruto bedrag in.'],
    ['a negative gross amount', { brutoJaar: '-5000' }, 'brutoJaar', geenBedrag],
    ['a negative amount received', { alOntvangen: '-1' }, 'alOntvangen', geenBedrag],
    ['a negative loonheffing', { ingehoudenLh: '-598' }, 'ingehoudenLh', geenBedrag],
    ['an empty loonheffing', { ingehoudenLh: '' }, 'ingehoudenLh', geenBedrag],
    ['a missing Zvw amount', { ingehoudenZvw: undefined }, 'ingehoudenZvw', geenBedrag],
    ['the text abc', { alOntvangen: 'abc' }, 'alOntvangen', geenBedrag],
    ['5.0.0', { brutoJaar: '5.0.0' }, 'brutoJaar', geenBedrag],
    ['5,000.50', { brutoJaar: '5,000.50' }, 'brutoJaar', geenBedrag],
    ['three decimals', { ingehoudenZvw: '162,485' }, 'ingehoudenZvw', geenBedrag],
    [
      'an unknown lhkStatus',
      { lhkStatus: 'MISSCHIEN' },
      'lhkStatus',
      'Kies Ja, Nee of Weet ik niet.',
    ],
    ['a missing lhkStatus', { lhkStatus: undefined }, 'lhkStatus', 'Kies Ja, Nee of Weet ik niet.'],
  ])('answers 400 with fouten for %s and stores nothing', async (_, wijziging, veld, melding) => {
    const api = maakApi();

    const response = await voegToe(api, { ...WALKTHROUGH, ...wijziging });

    expect(response.status).toBe(400);
    expectValidResponse('addInkomsten', response);
    expect(response.body).toMatchObject({
      title: 'Verplichte gegevens ontbreken',
      burgerActie: 'Controleer wat u heeft ingevuld.',
      fouten: [{ veld, melding }],
    });
    expect(api.store.lees(SESSIE, 'bram').lijfrentes).toEqual([]);
  });

  it('lists every wrong field, in the order of the form', async () => {
    const api = maakApi();

    const response = await voegToe(api, {
      naam: '',
      brutoJaar: '',
      alOntvangen: 'x',
      ingehoudenLh: '1',
      ingehoudenZvw: '-1',
      lhkStatus: 'x',
    });

    expect(response.status).toBe(400);
    expectValidResponse('addInkomsten', response);
    expect(response.body.fouten.map((f) => f.veld)).toEqual([
      'naam',
      'brutoJaar',
      'alOntvangen',
      'ingehoudenZvw',
      'lhkStatus',
    ]);
  });

  it.each([
    ['not JSON', '{'],
    ['the text null', 'null'],
    ['a JSON array', '[]'],
    ['a JSON string', '"lijfrente"'],
    ['an unknown field', JSON.stringify({ ...WALKTHROUGH, bsn: '123' })],
    ['an amount as a number', JSON.stringify({ ...WALKTHROUGH, brutoJaar: 5000 })],
    ['a name over 200 characters', JSON.stringify({ ...WALKTHROUGH, naam: 'x'.repeat(201) })],
  ])('answers 400 Aanvraag niet leesbaar for %s', async (_, body) => {
    const api = maakApi();

    const response = await api.handle(
      {
        method: 'POST',
        path: '/api/v1/inkomsten',
        headers: { 'X-PA-Sessie': SESSIE },
        body,
      },
      {}
    );

    expect(response.status).toBe(400);
    expectValidResponse('addInkomsten', response);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Aanvraag niet leesbaar',
      status: 400,
      burgerActie: 'Ga terug en probeer het opnieuw.',
    });
    expect(api.store.lees(SESSIE, 'bram').lijfrentes).toEqual([]);
  });

  it('accepts a body the host already parsed', async () => {
    const api = maakApi();

    const response = await api.handle(
      { method: 'POST', path: '/api/v1/inkomsten', headers: {}, body: WALKTHROUGH },
      {}
    );

    expect(response.status).toBe(201);
    expectValidResponse('addInkomsten', response);
  });

  it('keeps at most 10 lijfrentes per tab and scenario', async () => {
    const api = maakApi();
    for (let i = 0; i < 10; i++) {
      const toegevoegd = await voegToe(api, WALKTHROUGH);
      expect(toegevoegd.status).toBe(201);
      expectValidResponse('addInkomsten', toegevoegd);
    }

    const response = await voegToe(api, WALKTHROUGH);

    expect(response.status).toBe(400);
    expectValidResponse('addInkomsten', response);
    expect(response.body.title).toBe('Aanvraag niet leesbaar');
    expect(api.store.lees(SESSIE, 'bram').lijfrentes).toHaveLength(10);
    // Another scenario of the same tab has its own room.
    const elders = await voegToe(api, WALKTHROUGH, { scenario: 'lhk-een' });
    expect(elders.status).toBe(201);
    expectValidResponse('addInkomsten', elders);
  });

  it('keeps a lijfrente in its own tab and scenario', async () => {
    const api = maakApi();
    await voegToe(api, WALKTHROUGH);

    const anderTabblad = await api.verzoek('GET', '/inkomsten', {
      headers: { 'X-PA-Sessie': '00000000-0000-4000-8000-000000000000' },
    });
    const anderScenario = await api.verzoek('GET', '/inkomsten', { scenario: 'lhk-een' });

    expectValidResponse('listInkomsten', anderTabblad);
    expectValidResponse('listInkomsten', anderScenario);
    expect(anderTabblad.body.bronnen).toHaveLength(3);
    expect(anderScenario.body.bronnen).toHaveLength(3);
  });
});

describe('POST /inkomsten/bevestiging', () => {
  it('records the confirmation and answers 204 without a body', async () => {
    const api = maakApi();

    const response = await api.verzoek('POST', '/inkomsten/bevestiging');

    expect(response.status).toBe(204);
    expectValidResponse('bevestigInkomsten', response);
    const { body } = await api.verzoek('GET', '/inkomsten');
    expect(body.compleetBevestigd).toBe(true);
  });

  it('starts unconfirmed', async () => {
    const { body } = await maakApi().verzoek('GET', '/inkomsten');

    expect(body.compleetBevestigd).toBe(false);
  });
});
