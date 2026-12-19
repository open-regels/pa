import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

import { contractExample, contractExamples, jsonResponses } from '../test/contractExamples';
import * as schemas from './schemas';

type Case = [string, z.ZodObject, string, number];

// Every response with a JSON body, by operation and status; the test below checks this list
// against the contract. Problems are listed for every status that declares one, so a page can
// always read `title` and `burgerActie`. `getOpenapi 200` is the contract itself: no page reads it.
const CASES: Case[] = [
  ['Situatie', schemas.Situatie, 'getSituatie', 200],
  ['Inkomsten', schemas.Inkomsten, 'listInkomsten', 200],
  ['Bron', schemas.Bron, 'addInkomsten', 201],
  ['Loonheffingskorting', schemas.Loonheffingskorting, 'listLoonheffingskorting', 200],
  ['LhkRij', schemas.LhkRij, 'getLoonheffingskorting', 200],
  ['LhkRij', schemas.LhkRij, 'setLoonheffingskorting', 200],
  ['Prognose', schemas.Prognose, 'getPrognose', 200],
  ['Regelversies', schemas.Regelversies, 'listRegelversies', 200],
  ['AltchaUitdaging', schemas.AltchaUitdaging, 'getFeedbackUitdaging', 200],
  ['FeedbackOntvangen', schemas.FeedbackOntvangen, 'createFeedback', 201],
  ['Probleem', schemas.Probleem, 'getOpenapi', 500],
  ['Probleem', schemas.Probleem, 'getSituatie', 406],
  ['Probleem', schemas.Probleem, 'getSituatie', 500],
  ['Probleem', schemas.Probleem, 'listInkomsten', 406],
  ['Probleem', schemas.Probleem, 'listInkomsten', 500],
  ['Probleem', schemas.Probleem, 'addInkomsten', 400],
  ['Probleem', schemas.Probleem, 'addInkomsten', 406],
  ['Probleem', schemas.Probleem, 'addInkomsten', 500],
  ['Probleem', schemas.Probleem, 'bevestigInkomsten', 406],
  ['Probleem', schemas.Probleem, 'bevestigInkomsten', 500],
  ['Probleem', schemas.Probleem, 'listLoonheffingskorting', 406],
  ['Probleem', schemas.Probleem, 'listLoonheffingskorting', 500],
  ['Probleem', schemas.Probleem, 'getLoonheffingskorting', 404],
  ['Probleem', schemas.Probleem, 'getLoonheffingskorting', 406],
  ['Probleem', schemas.Probleem, 'getLoonheffingskorting', 500],
  ['Probleem', schemas.Probleem, 'setLoonheffingskorting', 400],
  ['Probleem', schemas.Probleem, 'setLoonheffingskorting', 404],
  ['Probleem', schemas.Probleem, 'setLoonheffingskorting', 406],
  ['Probleem', schemas.Probleem, 'setLoonheffingskorting', 500],
  ['Probleem', schemas.Probleem, 'getPrognose', 400],
  ['Probleem', schemas.Probleem, 'getPrognose', 404],
  ['Probleem', schemas.Probleem, 'getPrognose', 406],
  ['Probleem', schemas.Probleem, 'getPrognose', 500],
  ['Probleem', schemas.Probleem, 'getPrognose', 503],
  ['Probleem', schemas.Probleem, 'listRegelversies', 406],
  ['Probleem', schemas.Probleem, 'listRegelversies', 500],
  ['Probleem', schemas.Probleem, 'listRegelversies', 503],
  ['Probleem', schemas.Probleem, 'getFeedbackUitdaging', 404],
  ['Probleem', schemas.Probleem, 'getFeedbackUitdaging', 406],
  ['Probleem', schemas.Probleem, 'getFeedbackUitdaging', 500],
  ['Probleem', schemas.Probleem, 'getFeedbackUitdaging', 503],
  ['Probleem', schemas.Probleem, 'createFeedback', 400],
  ['Probleem', schemas.Probleem, 'createFeedback', 404],
  ['Probleem', schemas.Probleem, 'createFeedback', 406],
  ['Probleem', schemas.Probleem, 'createFeedback', 413],
  ['Probleem', schemas.Probleem, 'createFeedback', 429],
  ['Probleem', schemas.Probleem, 'createFeedback', 500],
  ['Probleem', schemas.Probleem, 'createFeedback', 503],
];
const NIET_GEPARSED = [['getOpenapi', 200]];

describe('response schemas', () => {
  it('cover every JSON response in the contract', () => {
    const gedekt = [
      ...CASES.map(([, , id, status]) => `${id} ${status}`),
      ...NIET_GEPARSED.map(([id, status]) => `${id} ${status}`),
    ];
    const inContract = jsonResponses().map(([id, status]) => `${id} ${status}`);

    expect(inContract.length).toBeGreaterThan(0);
    expect(inContract.filter((paar) => !gedekt.includes(paar))).toEqual([]);
  });

  it.each(CASES)('%s parses every example of %s %s', (_, schema, operationId, status) => {
    for (const [name, example] of Object.entries(contractExamples(operationId, status))) {
      const parsed = schema.safeParse(example);
      expect(parsed.error?.issues ?? [], name).toEqual([]);
    }
  });

  it.each(CASES)(
    '%s rejects an example of %s %s without a required field',
    (_, schema, operationId, status) => {
      const example = contractExample(operationId, status) as Record<string, unknown>;
      const required = Object.entries(schema.shape as Record<string, z.ZodType>)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key);

      expect(required.length).toBeGreaterThan(0);
      for (const key of required) {
        const zonder = { ...example };
        delete zonder[key];
        expect(schema.safeParse(zonder).success, key).toBe(false);
      }
    }
  );

  it('keeps the messages per field of a refused lijfrente', () => {
    const probleem = schemas.Probleem.parse(contractExample('addInkomsten', 400));

    expect(probleem.fouten?.length).toBeGreaterThan(0);
    expect(probleem.fouten?.[0]).toEqual({
      veld: expect.any(String) as string,
      melding: expect.any(String) as string,
    });
  });

  it('rejects a forecast status it does not know', () => {
    const prognose = contractExample('getPrognose', 200) as { status: object };
    const status = { ...prognose.status, code: 'GESCHAT' };

    expect(schemas.Status.safeParse(status).success).toBe(false);
  });

  it('accepts a breakdown row without an amount, and never makes it 0', () => {
    const regel = { code: 'VOORLOPIGE_AANSLAG', label: 'Voorlopige aanslag betaald', bedrag: null };

    expect(schemas.OpbouwRegel.parse(regel).bedrag).toBeNull();
  });

  it('requires the signal of rule F11 in a forecast', () => {
    const { prognose } = schemas.Prognose.parse(contractExample('getPrognose', 200));
    if (!prognose) throw new Error('the first example has a forecast');
    const signaal = { tekst: prognose.signaal.tekst };

    expect(schemas.Prognose.shape.prognose.safeParse({ ...prognose, signaal }).success).toBe(false);
  });

  it('accepts a trace input that is missing (null)', () => {
    const invoer = { gegeven: 'D14', omschrijving: 'Ingehouden loonheffing', waarde: null };

    expect(
      schemas.SpoorInvoer.safeParse({ ...invoer, eenheid: 'EURO', herkomst: 'BRON' }).success
    ).toBe(true);
  });

  // Contract 1.3.0: the unit is required, from the contract's list; the words are optional.
  it('requires a known unit on a trace input and keeps its words', () => {
    const invoer = { gegeven: 'D06', omschrijving: 'Type', waarde: 'PENSIOEN', herkomst: 'BRON' };

    expect(schemas.SpoorInvoer.safeParse(invoer).success).toBe(false);
    expect(schemas.SpoorInvoer.safeParse({ ...invoer, eenheid: 'GELD' }).success).toBe(false);
    expect(schemas.SpoorInvoer.parse({ ...invoer, eenheid: 'CODE' })).not.toHaveProperty(
      'waardeTekst'
    );
    expect(
      schemas.SpoorInvoer.parse({ ...invoer, eenheid: 'CODE', waardeTekst: 'Pensioen' }).waardeTekst
    ).toBe('Pensioen');
  });

  // Screen 6b links each parameter source: only a web address may become a link.
  // A bad address is dropped, not the whole forecast (review M3): the source then shows as text.
  it('keeps a parameter source http(s) address and drops any other', () => {
    const bron = { code: 'BD-box1', titel: 'Belastingdienst, Box 1' };
    const waarde = (url?: string) => ({
      code: 'tariefSchijf2',
      naam: 'Tarief tweede schijf',
      waarde: 37.56,
      eenheid: 'PROCENT',
      bronnen: [url === undefined ? bron : { ...bron, url }],
      status: 'UIT_HET_ONTWERP',
    });
    const adres = (url?: string) => schemas.ParameterWaarde.parse(waarde(url)).bronnen[0]?.url;

    expect(adres()).toBeUndefined();
    expect(adres('https://www.belastingdienst.nl/')).toBe('https://www.belastingdienst.nl/');
    expect(adres('http://example.org/a')).toBe('http://example.org/a');
    for (const url of [
      'javascript:alert(1)',
      'data:text/html,x',
      '/uitleg',
      'ftp://example.org/',
    ]) {
      const parsed = schemas.ParameterWaarde.safeParse(waarde(url));
      expect(parsed.success, url).toBe(true);
      expect(parsed.data?.bronnen[0], url).toEqual(bron);
    }
  });

  // Screens 1b, 2, 5 and 8 make an action's `href` a link: only a path of this site or an
  // absolute https address is kept (contract, `Actie`). Any other is dropped, not the whole response, and the
  // action then shows without its link (Task 32, as the parameter sources above).
  it("keeps an action's path of this site or https address and drops any other", () => {
    const actie = {
      type: 'bereken-later-opnieuw',
      titel: 'Bereken later opnieuw',
      tekst: 'Tekst',
      linkTekst: 'Terug naar het begin',
    };
    const adres = (href: string) => schemas.Actie.parse({ ...actie, href }).href;

    for (const href of [
      '/',
      '/inkomsten/toevoegen',
      'https://www.belastingdienst.nl/wps/wcm/connect/nl/voorlopige-aanslag/voorlopige-aanslag',
    ]) {
      expect(adres(href), href).toBe(href);
    }
    for (const href of [
      'javascript:alert(1)',
      'data:text/html,x',
      '//example.org/',
      '/\\example.org/',
      'ftp://example.org/',
      'http://example.org/a',
      'inkomsten',
      // A browser strips tab, CR and LF from an address, so these would lead to example.org
      // (Task 32 review I1).
      '/\t/example.org',
      '/\n\\example.org',
      '/\r/example.org',
    ]) {
      const parsed = schemas.Actie.safeParse({ ...actie, href });
      expect(parsed.success, href).toBe(true);
      expect(parsed.data?.href, href).toBeUndefined();
    }
  });

  it('ignores fields it does not know, as the version policy allows', () => {
    const example = contractExample('listInkomsten', 200) as Record<string, unknown>;

    expect(schemas.Inkomsten.safeParse({ ...example, nieuwVeld: 1 }).success).toBe(true);
  });
});
