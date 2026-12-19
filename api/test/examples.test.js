// Every response in the contract carries an example, and every example is valid against its
// own schema. The API handlers and the front-end tests use these examples as fixtures, so a
// wrong example would let a wrong handler or page pass.
import { readFileSync } from 'node:fs';

import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';

import {
  compileSchema,
  contract,
  examplesFor,
  expectValidResponse,
  operations,
  resolveRef,
} from './contract.js';

const OPERATION_IDS = [
  'getOpenapi',
  'getSituatie',
  'listInkomsten',
  'addInkomsten',
  'bevestigInkomsten',
  'listLoonheffingskorting',
  'getLoonheffingskorting',
  'setLoonheffingskorting',
  'getPrognose',
  'listRegelversies',
  'getFeedbackUitdaging',
  'createFeedback',
];

const responses = () =>
  operations().flatMap(({ operation }) =>
    Object.entries(operation.responses).map(([status, response]) => ({
      name: `${operation.operationId} ${status}`,
      operationId: operation.operationId,
      status,
      response: resolveRef(response),
    }))
  );

const mediaPerResponse = () =>
  responses().flatMap(({ name, response }) =>
    Object.entries(response.content ?? {}).map(([mediaType, media]) => ({
      name: `${name} ${mediaType}`,
      media,
    }))
  );

const requestBodies = () =>
  operations()
    .filter(({ operation }) => operation.requestBody)
    .flatMap(({ operation }) =>
      Object.entries(resolveRef(operation.requestBody).content).map(([mediaType, media]) => ({
        name: `${operation.operationId} request ${mediaType}`,
        media,
      }))
    );

const headersFor = (operationId, status) =>
  Object.fromEntries(
    Object.keys(resolveRef(findResponse(operationId, status)).headers ?? {}).map((name) => [
      name,
      name === 'Content-Language' ? 'nl' : contract.info.version,
    ])
  );

const findResponse = (operationId, status) =>
  operations().find(({ operation }) => operation.operationId === operationId).operation.responses[
    status
  ];

describe('contract', () => {
  it('has exactly the operations of the baseline', () => {
    expect(operations().map(({ operation }) => operation.operationId)).toEqual(OPERATION_IDS);
  });

  it('is version 1.6.0, the same as the package', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(contract.info.version).toBe('1.6.0');
    expect(pkg.version).toBe(contract.info.version);
  });

  it('reads the same in YAML 1.1 tools, so no date turns into a timestamp', () => {
    const source = readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8');
    expect(JSON.parse(JSON.stringify(parse(source, { version: '1.1' })))).toEqual(contract);
  });

  it.each(responses())('$name declares Content-Language and API-Version', ({ response }) => {
    expect(Object.keys(response.headers ?? {})).toEqual(
      expect.arrayContaining(['Content-Language', 'API-Version'])
    );
  });
});

describe('contract examples', () => {
  it.each(mediaPerResponse())('$name has at least one example', ({ media }) => {
    expect(Object.keys(media.examples ?? {}).length).toBeGreaterThan(0);
  });

  it.each(mediaPerResponse())('$name has only valid examples', ({ media }) => {
    const validate = compileSchema(media.schema);
    for (const [exampleName, example] of Object.entries(media.examples ?? {})) {
      const valid = validate(example.value);
      expect(valid, `${exampleName}: ${JSON.stringify(validate.errors, null, 2)}`).toBe(true);
    }
  });

  it.each(requestBodies())('$name has only valid examples', ({ media }) => {
    const examples = Object.entries(media.examples ?? {});
    expect(examples.length).toBeGreaterThan(0);
    const validate = compileSchema(media.schema);
    for (const [exampleName, example] of examples) {
      const valid = validate(example.value);
      expect(valid, `${exampleName}: ${JSON.stringify(validate.errors, null, 2)}`).toBe(true);
    }
  });

  it('gives NieuweLijfrente a request example with amounts as typed', () => {
    const media = resolveRef(
      operations().find(({ operation }) => operation.operationId === 'addInkomsten').operation
        .requestBody
    ).content['application/json'];
    expect(media.schema.$ref).toBe('#/components/schemas/NieuweLijfrente');
    const [lijfrente] = Object.values(media.examples).map((example) => example.value);
    expect(lijfrente.ingehoudenZvw).toBe('162,48');
  });

  it('gives the forecast for Bram and for a missing withholding', () => {
    const { bram, 'lh-ontbreekt': ontbreekt } = examplesFor('getPrognose', 200);
    expect(bram.status.code).toBe('INDICATIEF');
    expect(bram.prognose.saldo).toEqual({ soort: 'BIJBETALEN', bedrag: 10635.49 });
    expect(ontbreekt.status.code).toBe('NIET_BEREKENBAAR');
    expect(ontbreekt).not.toHaveProperty('prognose');
    for (const scenario of ontbreekt.scenarios) expect(scenario).not.toHaveProperty('saldo');
  });

  it('lists field errors in the 400 of addInkomsten', () => {
    for (const probleem of Object.values(examplesFor('addInkomsten', 400))) {
      expect(probleem.fouten.length).toBeGreaterThan(0);
    }
  });

  it('shows no euro amount in the explanation or scenarios under NIET_BEREKENBAAR', () => {
    const { 'lh-ontbreekt': ontbreekt } = examplesFor('getPrognose', 200);
    expect(JSON.stringify([ontbreekt.uitleg, ontbreekt.scenarios])).not.toContain('€');
  });

  it('traces every rule F01 to F12 for Bram, as screen 6b lists them', () => {
    const { spoor } = examplesFor('getPrognose', 200).bram;
    expect(spoor.tussenresultaten.map(({ regel }) => regel)).toEqual(
      Array.from({ length: 12 }, (_, i) => `F${String(i + 1).padStart(2, '0')}`)
    );
    for (const waarde of spoor.parameterset.waarden) {
      expect(waarde.naam).toBeTruthy();
      expect(waarde.bronnen.length).toBeGreaterThan(0);
    }
  });

  // Task 30a, contract 1.3.0: screen 6b writes each input by its unit or in words.
  it.each(Object.keys(examplesFor('getPrognose', 200)))(
    'gives every trace input of %s a unit, and every code its words where there are some',
    (naam) => {
      const { spoor } = examplesFor('getPrognose', 200)[naam];
      for (const item of spoor.invoer) {
        expect(item.eenheid, item.gegeven).toBeTruthy();
        // Words for a code, or for an empty end date (an open-ended relation; owner, I1).
        if (item.gegeven === 'D08' && item.waarde === null) {
          expect(item.waardeTekst, `D08 ${item.bronId}`).toBe('Geen einddatum');
        } else if (item.eenheid !== 'CODE') {
          expect(item, item.gegeven).not.toHaveProperty('waardeTekst');
        }
      }
      const gecodeerd = spoor.invoer.filter((i) => ['D06', 'D09', 'D10'].includes(i.gegeven));
      for (const item of gecodeerd.filter((i) => i.waarde !== null)) {
        expect(item.waardeTekst, `${item.gegeven} ${item.bronId}`).toBeTruthy();
      }
      const instantie = spoor.invoer.find((i) => i.gegeven === 'scenarioBInstantie');
      expect(instantie).toMatchObject({ waarde: null, waardeTekst: 'Niet gekozen' });
    }
  );

  // Task 32, contract 1.4.0: the way back to the start is the action's own link (screen 8).
  it.each(Object.keys(examplesFor('getPrognose', 200)))(
    'gives the action bereken-later-opnieuw of %s its link back to the start',
    (naam) => {
      const { acties } = examplesFor('getPrognose', 200)[naam];
      const actie = acties.find((a) => a.type === 'bereken-later-opnieuw');
      if (actie) expect(actie).toMatchObject({ linkTekst: 'Terug naar het begin', href: '/' });
    }
  );

  it('gives scenario B a valid example of a payer not counted', () => {
    const property = contract.components.schemas.Scenario.properties.nietMeegerekend;
    expect(compileSchema(property)(property.example)).toBe(true);
  });

  it.each([
    ['getSituatie', (body) => body.uitleg],
    ['listLoonheffingskorting', (body) => [body.signaal]],
  ])('%s still answers when the rule engine cannot be reached', (operationId, teksten) => {
    const body = examplesFor(operationId, 200)['operaton-onbereikbaar'];
    expect(body.uitlegBeschikbaar).toBe(false);
    expect(teksten(body).map(({ tekst }) => tekst)).toEqual([
      'Deze uitleg is nu niet beschikbaar.',
    ]);
  });

  it('gives binnenScope exactly when the explanation is available', () => {
    for (const body of Object.values(examplesFor('getSituatie', 200))) {
      expect('binnenScope' in body).toBe(body.uitlegBeschikbaar);
    }
    const { signaal } = examplesFor('listLoonheffingskorting', 200)['operaton-onbereikbaar'];
    expect(signaal).not.toHaveProperty('meervoudigeLoonheffingskorting');
  });

  it('contains no placeholder in any example', () => {
    expect(JSON.stringify(contract)).not.toContain('…');
  });
});

describe('expectValidResponse', () => {
  const bram = () => structuredClone(examplesFor('getPrognose', 200).bram);
  const response = (body) => ({
    status: 200,
    headers: { ...headersFor('getPrognose', '200'), 'Content-Type': 'application/json' },
    body,
  });

  it('accepts an example response', () => {
    expect(() => expectValidResponse('getPrognose', response(bram()))).not.toThrow();
  });

  it('rejects a body without a required field', () => {
    const body = bram();
    delete body.status;
    expect(() => expectValidResponse('getPrognose', response(body))).toThrow();
  });

  it('rejects a response without the API-Version header', () => {
    const missing = response(bram());
    delete missing.headers['API-Version'];
    expect(() => expectValidResponse('getPrognose', missing)).toThrow();
  });

  it('rejects a status the operation does not declare', () => {
    expect(() =>
      expectValidResponse('getPrognose', { ...response(bram()), status: 418 })
    ).toThrow();
  });

  it('rejects an unknown field, such as a typo', () => {
    const body = bram();
    body.inkomen.verzamelInkomen = body.inkomen.verzamelinkomen;
    expect(() => expectValidResponse('getPrognose', response(body))).toThrow();
  });

  it('rejects a Content-Language other than nl', () => {
    const wrong = response(bram());
    wrong.headers['Content-Language'] = 'en';
    expect(() => expectValidResponse('getPrognose', wrong)).toThrow();
  });

  it('rejects an API-Version other than the contract version', () => {
    const wrong = response(bram());
    wrong.headers['API-Version'] = '0.9.0';
    expect(() => expectValidResponse('getPrognose', wrong)).toThrow();
  });

  it('rejects a problem response sent as application/json', () => {
    const operaton = examplesFor('getPrognose', 503).operaton;
    const problem = (contentType) => ({
      status: 503,
      headers: { ...headersFor('getPrognose', '503'), 'Content-Type': contentType },
      body: operaton,
    });
    expect(() =>
      expectValidResponse('getPrognose', problem('application/problem+json'))
    ).not.toThrow();
    expect(() => expectValidResponse('getPrognose', problem('application/json'))).toThrow();
  });

  it('accepts a 204 with an empty body', () => {
    const empty = { status: 204, headers: headersFor('bevestigInkomsten', '204'), body: '' };
    expect(() => expectValidResponse('bevestigInkomsten', empty)).not.toThrow();
  });
});
