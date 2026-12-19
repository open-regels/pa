import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  maakApi,
  onbereikbaar,
  onleesbareRegelversies,
  SESSIE,
  WALKTHROUGH,
} from '../../test/api.js';
import { examplesFor, expectValidResponse } from '../../test/contract.js';
import { voorbeeldUitkomst } from '../../test/uitkomst.js';

const lijst = examplesFor('listLoonheffingskorting', 200);
const rij = examplesFor('setLoonheffingskorting', 200);
const nietGevonden = examplesFor('setLoonheffingskorting', 404);

const metF11 = (F11) => () => ({ ...voorbeeldUitkomst(), F11 });

// The lijfrente gets a fresh id; the contract's example uses b-9fwd.
const metId = (rijen, id) => rijen.map((r) => (r.bronId === 'b-9fwd' ? { ...r, bronId: id } : r));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /loonheffingskorting', () => {
  it('gives Bram one row per source and the F11 signal that names 3', async () => {
    const api = maakApi();
    const { body: lijfrente } = await api.verzoek('POST', '/inkomsten', { body: WALKTHROUGH });

    const response = await api.verzoek('GET', '/loonheffingskorting');

    expect(response.status).toBe(200);
    expectValidResponse('listLoonheffingskorting', response);
    expect(response.body).toEqual({
      ...lijst.bram,
      rijen: metId(lijst.bram.rijen, lijfrente.id),
    });
    expect(response.body.signaal.tekst).toContain('bij 3 instanties');
    expect(api.client.evaluatePrognose).toHaveBeenCalledTimes(1);
  });

  it('names the payer whose status is unknown for lhk-onbekend', async () => {
    const api = maakApi({ uitkomst: metF11({ aantalJa: 2, onbekend: ['b-p4tz'], signaal: true }) });

    const response = await api.verzoek('GET', '/loonheffingskorting', { scenario: 'lhk-onbekend' });

    expect(response.status).toBe(200);
    expectValidResponse('listLoonheffingskorting', response);
    expect(response.body).toEqual(lijst['lhk-onbekend']);
    expect(response.body.signaal.aanvulling).toBe(
      'Bij Recycle Steel BV weten we het niet. Misschien staat de korting daar ook aan.'
    );
  });

  it('gives no warning text when F11 gives no signal', async () => {
    const api = maakApi({ uitkomst: metF11({ aantalJa: 1, onbekend: [], signaal: false }) });

    const response = await api.verzoek('GET', '/loonheffingskorting', { scenario: 'lhk-een' });

    expect(response.status).toBe(200);
    expectValidResponse('listLoonheffingskorting', response);
    expect(response.body.signaal).toEqual({ meervoudigeLoonheffingskorting: false });
    expect(response.body.rijen.map((r) => r.status)).toEqual(['JA', 'NEE', 'NEE']);
  });

  it('still answers with the rows when the rule engine cannot be reached', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const api = maakApi({ fout: onbereikbaar() });
    const { body: lijfrente } = await api.verzoek('POST', '/inkomsten', { body: WALKTHROUGH });

    const response = await api.verzoek('GET', '/loonheffingskorting');

    expect(response.status).toBe(200);
    expectValidResponse('listLoonheffingskorting', response);
    const verwacht = lijst['operaton-onbereikbaar'];
    expect(response.body).toEqual({ ...verwacht, rijen: metId(verwacht.rijen, lijfrente.id) });
    expect(response.body.signaal).toEqual({ tekst: 'Deze uitleg is nu niet beschikbaar.' });
  });
});

describe('GET /loonheffingskorting with an unusable F11', () => {
  const bramZonderLijfrente = lijst['operaton-onbereikbaar'].rijen.filter(
    (r) => r.bronId !== 'b-9fwd'
  );

  it.each([
    ['F11 null', null],
    ['onbekend null', { aantalJa: 3, onbekend: null, signaal: true }],
    ['objects in onbekend', { aantalJa: 2, onbekend: [{ bronId: 'b-p4tz' }], signaal: true }],
    [
      'a source in onbekend that was not sent',
      { aantalJa: 2, onbekend: ['b-zzzz'], signaal: true },
    ],
    ['signaal null', { aantalJa: 3, onbekend: [], signaal: null }],
    ['aantalJa null', { aantalJa: null, onbekend: [], signaal: true }],
  ])('treats %s as unavailable', async (_, F11) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const api = maakApi({ uitkomst: metF11(F11) });

    const response = await api.verzoek('GET', '/loonheffingskorting');

    expect(response.status).toBe(200);
    expectValidResponse('listLoonheffingskorting', response);
    expect(response.body).toEqual({
      uitlegBeschikbaar: false,
      rijen: bramZonderLijfrente,
      signaal: { tekst: 'Deze uitleg is nu niet beschikbaar.' },
    });
  });

  it('answers with the fallback when the published versions cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const api = maakApi({ regelversies: onleesbareRegelversies() });

    const response = await api.verzoek('GET', '/loonheffingskorting');

    expect(response.status).toBe(200);
    expect(response.body.signaal).toEqual({ tekst: 'Deze uitleg is nu niet beschikbaar.' });
  });

  it('answers with the fallback when the engine cannot be reached on the network', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const api = maakApi({ netwerkfout: true });

    const response = await api.verzoek('GET', '/loonheffingskorting');

    expect(response.status).toBe(200);
    expect(response.body.signaal).toEqual({ tekst: 'Deze uitleg is nu niet beschikbaar.' });
  });
});

describe('GET /loonheffingskorting/{bronId}', () => {
  const een = examplesFor('getLoonheffingskorting', 200);
  const haal = (api, bronId, opties = {}) =>
    api.verzoek('GET', `/loonheffingskorting/${bronId}`, opties);

  it('gives one source’s row, as the source delivered it', async () => {
    const api = maakApi();

    const response = await haal(api, 'b-3k9q');

    expect(response.status).toBe(200);
    expectValidResponse('getLoonheffingskorting', response);
    expect(response.body).toEqual(een.svb);
  });

  it('gives the row of a source whose status is unknown, with its sentence', async () => {
    const api = maakApi();

    const response = await haal(api, 'b-p4tz', { scenario: 'lhk-onbekend' });

    expect(response.status).toBe(200);
    expectValidResponse('getLoonheffingskorting', response);
    expect(response.body).toEqual(een['recycle-steel-onbekend']);
  });

  it('gives the same row as the list', async () => {
    const api = maakApi();

    const { body: rij } = await haal(api, 'b-7m2x');
    const { body: lijst } = await api.verzoek('GET', '/loonheffingskorting');

    expect(rij).toEqual(lijst.rijen.find((r) => r.bronId === 'b-7m2x'));
  });

  it('gives the citizen’s answer once it is given', async () => {
    const api = maakApi();
    await api.verzoek('PUT', '/loonheffingskorting/b-7m2x', { body: { status: 'NEE' } });

    const response = await haal(api, 'b-7m2x');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(rij['metabo-nee']);
  });

  it('does not ask the rule engine', async () => {
    const api = maakApi();

    await haal(api, 'b-3k9q');
    await haal(api, 'b-nope');

    expect(api.operaton).not.toHaveBeenCalled();
    expect(api.client.evaluatePrognose).not.toHaveBeenCalled();
  });

  it('answers when the rule engine cannot be reached', async () => {
    const api = maakApi({ netwerkfout: true });

    const response = await haal(api, 'b-3k9q');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(een.svb);
  });

  it.each([
    ['an unknown source', 'b-nope'],
    ['a malformed id', 'B-7M2X'],
    ['an id too long', 'b-7m2xx'],
  ])('answers 404 for %s', async (_, bronId) => {
    const api = maakApi();

    const response = await haal(api, bronId);

    expect(response.status).toBe(404);
    expectValidResponse('getLoonheffingskorting', response);
    expect(response.body).toEqual(nietGevonden.bron);
  });

  it('answers 404 for a lijfrente of another scenario', async () => {
    const api = maakApi();
    const { body: lijfrente } = await api.verzoek('POST', '/inkomsten', {
      body: WALKTHROUGH,
      scenario: 'lhk-een',
    });

    const response = await haal(api, lijfrente.id);

    expect(response.status).toBe(404);
  });
});

describe('PUT /loonheffingskorting/{bronId}', () => {
  const zet = (api, bronId, body, opties = {}) =>
    api.verzoek('PUT', `/loonheffingskorting/${bronId}`, { body, ...opties });

  it('records the citizen’s answer; the row then counts as given by the citizen', async () => {
    const api = maakApi();

    const response = await zet(api, 'b-7m2x', { status: 'NEE' });

    expect(response.status).toBe(200);
    expectValidResponse('setLoonheffingskorting', response);
    expect(response.body).toEqual(rij['metabo-nee']);
    const { body } = await api.verzoek('GET', '/loonheffingskorting');
    expect(body.rijen[1]).toEqual(rij['metabo-nee']);
    expect(api.store.lees(SESSIE, 'bram').lhkAntwoorden).toEqual({ 'b-7m2x': 'NEE' });
  });

  it('sends the citizen’s answer to the decision as D10', async () => {
    const api = maakApi();
    await zet(api, 'b-7m2x', { status: 'NEE' });

    await api.verzoek('GET', '/loonheffingskorting');

    const variabelen = JSON.stringify(api.client.evaluatePrognose.mock.calls[0][0]);
    expect(variabelen).toContain('NEE');
  });

  it('explains an answer of ONBEKEND as the row does for a source', async () => {
    const api = maakApi();

    const response = await zet(api, 'b-3k9q', { status: 'ONBEKEND' });

    expect(response.status).toBe(200);
    expectValidResponse('setLoonheffingskorting', response);
    expect(response.body).toEqual({
      bronId: 'b-3k9q',
      naam: 'SVB — AOW',
      uitvoerder: 'SVB',
      status: 'ONBEKEND',
      herkomst: 'BURGER',
      tekst: 'We weten niet of de korting hier aanstaat. We tellen dit niet als nee.',
    });
  });

  it('takes an answer for the citizen’s own lijfrente', async () => {
    const api = maakApi();
    const { body: lijfrente } = await api.verzoek('POST', '/inkomsten', { body: WALKTHROUGH });

    const response = await zet(api, lijfrente.id, { status: 'JA' });

    expect(response.status).toBe(200);
    expectValidResponse('setLoonheffingskorting', response);
    expect(response.body).toMatchObject({ bronId: lijfrente.id, status: 'JA', herkomst: 'BURGER' });
  });

  it('answers 404 for an unknown source and stores nothing', async () => {
    const api = maakApi();

    const response = await zet(api, 'b-nope', { status: 'NEE' });

    expect(response.status).toBe(404);
    expectValidResponse('setLoonheffingskorting', response);
    expect(response.body).toEqual(nietGevonden.bron);
    expect(api.store.lees(SESSIE, 'bram').lhkAntwoorden).toEqual({});
  });

  it('answers 404 for a lijfrente of another scenario', async () => {
    const api = maakApi();
    const { body: lijfrente } = await api.verzoek('POST', '/inkomsten', {
      body: WALKTHROUGH,
      scenario: 'lhk-een',
    });

    const response = await zet(api, lijfrente.id, { status: 'NEE' });

    expect(response.status).toBe(404);
    expectValidResponse('setLoonheffingskorting', response);
  });

  it.each([
    ['a malformed id', 'B-7M2X', { status: 'NEE' }],
    ['an id too long', 'b-7m2xx', { status: 'NEE' }],
    ['an unknown status', 'b-7m2x', { status: 'MISSCHIEN' }],
    ['a missing status', 'b-7m2x', {}],
    ['an unknown field', 'b-7m2x', { status: 'NEE', extra: 1 }],
    ['no body', 'b-7m2x', undefined],
  ])('answers 400 for %s and stores nothing', async (_, bronId, body) => {
    const api = maakApi();

    const response = await zet(api, bronId, body);

    expect(response.status).toBe(400);
    expectValidResponse('setLoonheffingskorting', response);
    expect(response.body).toEqual(
      examplesFor('setLoonheffingskorting', 400)['aanvraag-niet-leesbaar']
    );
    expect(api.store.lees(SESSIE, 'bram').lhkAntwoorden).toEqual({});
  });

  it('does not need the rule engine', async () => {
    const api = maakApi();

    await zet(api, 'b-7m2x', { status: 'NEE' });

    expect(api.client.evaluatePrognose).not.toHaveBeenCalled();
  });
});
