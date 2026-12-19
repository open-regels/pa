import { afterEach, describe, expect, it, vi } from 'vitest';

import { examplesFor, expectValidResponse } from '../../test/contract.js';
import { maakApi, onbereikbaar, onleesbareRegelversies } from '../../test/api.js';
import { voorbeeldUitkomst } from '../../test/uitkomst.js';

const voorbeeld = examplesFor('getSituatie', 200);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /situatie', () => {
  it('gives Bram his person data and the texts of F01 and F02', async () => {
    const { verzoek, client } = maakApi();

    const response = await verzoek('GET', '/situatie');

    expect(response.status).toBe(200);
    expectValidResponse('getSituatie', response);
    expect(response.body.persoon).toEqual(voorbeeld.bram.persoon);
    expect(response.body.uitlegBeschikbaar).toBe(true);
    expect(response.body.binnenScope).toBe(true);
    expect(response.body.uitleg).toEqual(voorbeeld.bram.uitleg);
    expect(response.body.acties).toEqual([]);
    expect(client.evaluatePrognose).toHaveBeenCalledTimes(1);
  });

  it('takes the first bracket limit in the F02 text from the decision', async () => {
    const { verzoek } = maakApi({
      uitkomst: () => ({
        ...voorbeeldUitkomst(),
        F02: { aowHeelJaar: true, eersteSchijfGrens: 41123, tariefgroep: 'AOW' },
      }),
    });

    const response = await verzoek('GET', '/situatie');

    expect(response.body.uitleg[1].tekst).toContain('Die schijf loopt voor u tot € 41.123.');
  });

  it('says so when F01 puts the citizen out of scope', async () => {
    const { verzoek } = maakApi({
      uitkomst: () => ({
        ...voorbeeldUitkomst(),
        F01: { binnenScope: false, reden: 'NIET_IN_NEDERLAND' },
        acties: ['vraag-advies-belastingdienst'],
      }),
    });

    const response = await verzoek('GET', '/situatie');

    expect(response.status).toBe(200);
    expectValidResponse('getSituatie', response);
    expect(response.body.binnenScope).toBe(false);
    expect(response.body.uitleg[0]).toEqual({
      code: 'F01',
      tekst:
        'U woont volgens de Belastingdienst niet in Nederland. Dan kunnen we uw belasting hier niet berekenen.',
    });
    // The action the DMN names, instead of the button (spec, screen 1b).
    expect(response.body.acties).toHaveLength(1);
    expect(response.body.acties[0]).toMatchObject({
      type: 'vraag-advies-belastingdienst',
      titel: 'Vraag de Belastingdienst om advies',
    });
    expect(response.body.acties[0]).not.toHaveProperty('href');
  });

  it('shows only the screen 1b actions of the decision, in its order', async () => {
    const { verzoek } = maakApi({
      uitkomst: () => ({
        ...voorbeeldUitkomst(),
        acties: ['bereken-later-opnieuw', 'vraag-advies-belastingdienst'],
      }),
    });

    const response = await verzoek('GET', '/situatie');

    expect(response.body.acties.map((a) => a.type)).toEqual(['vraag-advies-belastingdienst']);
  });

  it.each([
    ['a null F12 reason', (u) => u.F12.redenen.push(null)],
    ['a null parameter source', (u) => u.parameters.waarden[0].bronnen.push(null)],
  ])(
    'takes the fallback, not a 500, for %s in a part this page does not show',
    async (_, wijzig) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { verzoek } = maakApi({
        uitkomst: () => {
          const uitkomst = voorbeeldUitkomst();
          wijzig(uitkomst);
          return uitkomst;
        },
      });

      const response = await verzoek('GET', '/situatie');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(voorbeeld['operaton-onbereikbaar']);
      expect(warn).toHaveBeenCalledWith(expect.any(String), 'OperatonError');
    }
  );

  it.each([
    ['an unknown code', ['bel-ons-op']],
    ['a code that is not a string', [7]],
    ['no list', null],
    ['a prototype key', ['toString']],
  ])('treats acties with %s as unavailable', async (_wat, acties) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { verzoek } = maakApi({
      uitkomst: () => ({
        ...voorbeeldUitkomst(),
        F01: { binnenScope: false, reden: 'NIET_IN_NEDERLAND' },
        acties,
      }),
    });

    const response = await verzoek('GET', '/situatie');

    expect(response.status).toBe(200);
    expectValidResponse('getSituatie', response);
    expect(response.body).toEqual(voorbeeld['operaton-onbereikbaar']);
    expect(warn).toHaveBeenCalledWith(expect.any(String), 'OperatonError');
  });

  it.each([['ONBEKEND'], [null], [undefined], ['toString'], ['constructor'], ['__proto__']])(
    'treats out of scope with the F01 reason %j, which has no text, as unavailable',
    async (reden) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { verzoek } = maakApi({
        uitkomst: () => ({ ...voorbeeldUitkomst(), F01: { binnenScope: false, reden } }),
      });

      const response = await verzoek('GET', '/situatie');

      expect(response.status).toBe(200);
      expectValidResponse('getSituatie', response);
      expect(response.body).toEqual(voorbeeld['operaton-onbereikbaar']);
      expect(response.body).not.toHaveProperty('binnenScope');
      expect(warn).toHaveBeenCalledWith(expect.any(String), 'OperatonError');
    }
  );

  it('ignores the F01 reason when within scope', async () => {
    const { verzoek } = maakApi({
      uitkomst: () => ({ ...voorbeeldUitkomst(), F01: { binnenScope: true, reden: 'ONBEKEND' } }),
    });

    const response = await verzoek('GET', '/situatie');

    expect(response.status).toBe(200);
    expect(response.body.binnenScope).toBe(true);
    expect(response.body.uitleg).toEqual(voorbeeld.bram.uitleg);
  });

  it('still answers with the person data when the rule engine cannot be reached', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { verzoek } = maakApi({ fout: onbereikbaar() });

    const response = await verzoek('GET', '/situatie');

    expect(response.status).toBe(200);
    expectValidResponse('getSituatie', response);
    expect(response.body).toEqual(voorbeeld['operaton-onbereikbaar']);
    expect(response.body).not.toHaveProperty('binnenScope');
  });

  it('answers with the fallback when the engine cannot be reached on the network', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { verzoek } = maakApi({ netwerkfout: true });

    const response = await verzoek('GET', '/situatie');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(voorbeeld['operaton-onbereikbaar']);
  });

  it('answers with the fallback when the published versions cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { verzoek } = maakApi({ regelversies: onleesbareRegelversies() });

    const response = await verzoek('GET', '/situatie');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(voorbeeld['operaton-onbereikbaar']);
  });

  it.each([
    ['F01 null', { F01: null }],
    ['binnenScope null', { F01: { binnenScope: null, reden: null } }],
    ['binnenScope as text', { F01: { binnenScope: 'true', reden: null } }],
    ['F01 as a list', { F01: [] }],
    ['F02 without its limit', { F02: { aowHeelJaar: true, eersteSchijfGrens: null } }],
    ['aowHeelJaar null', { F02: { aowHeelJaar: null } }],
  ])('treats a decision output with %s as unavailable', async (_, wijziging) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { verzoek } = maakApi({ uitkomst: () => ({ ...voorbeeldUitkomst(), ...wijziging }) });

    const response = await verzoek('GET', '/situatie');

    expect(response.status).toBe(200);
    expectValidResponse('getSituatie', response);
    expect(response.body).toEqual(voorbeeld['operaton-onbereikbaar']);
  });

  it('gives no F02 text when F02 is null', async () => {
    const { verzoek } = maakApi({ uitkomst: () => ({ ...voorbeeldUitkomst(), F02: null }) });

    const response = await verzoek('GET', '/situatie');

    expect(response.status).toBe(200);
    expect(response.body.uitleg.map((u) => u.code)).toEqual(['F01']);
  });

  it('logs only the name of the engine error', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { verzoek } = maakApi({ fout: onbereikbaar() });

    await verzoek('GET', '/situatie');

    expect(warn).toHaveBeenCalledWith(expect.any(String), 'OperatonError');
  });

  it('answers 500 for an error that is not the rule engine', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { verzoek } = maakApi({ fout: new TypeError('bug') });

    const response = await verzoek('GET', '/situatie');

    expect(response.status).toBe(500);
  });

  it('sends the gathered data of the scenario to the decision', async () => {
    const { verzoek, client } = maakApi();

    await verzoek('GET', '/situatie', { scenario: 'lh-ontbreekt' });

    const variabelen = JSON.stringify(client.evaluatePrognose.mock.calls[0][0]);
    expect(variabelen).toContain('1958-05-12');
  });
});
