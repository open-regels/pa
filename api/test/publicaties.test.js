// The published versions of the rules (publications/README.md). Read statically, without an
// engine: each folder holds the DMN and the .ttl of the version it is named after, and nothing
// else checks that those two agree. The TTL App does not either: it reads decision tables only.
import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import { alsVariabelen } from '../src/operaton/invoer.js';
import { OPGENOMEN } from '../src/regels/opgenomen.js';
import { invoer } from './dmn/invoer.js';

// Git may check the files out with Windows line endings; the patterns below expect \n.
const lees = (pad) =>
  readFileSync(new URL(`../../${pad}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const dmnVan = (nummer) => lees(`publications/${nummer}/pa_prognose_2026.dmn`);
const ttlVan = (nummer) => lees(`publications/${nummer}/pa-prognose-2026.ttl`);

const HUIDIG = '2026.2';
const VERSIES = ['2026.1', HUIDIG];

const EENHEID = { EURO: 'EUR', PROCENT: 'PCT' };

/** `code value unit` per parameter of the DMN, sorted. */
const parametersUitDmn = (xml) =>
  [...xml.matchAll(/\{ code: "([^"]+)",.*? waarde: ([\d.]+), eenheid: "([^"]+)"/g)]
    .map(([, code, waarde, eenheid]) => `${code} ${Number(waarde)} ${EENHEID[eenheid]}`)
    .sort();

/** The same from the publication. */
const parametersUitTtl = (ttl) =>
  [
    ...ttl.matchAll(
      /skos:notation "([^"]+)" ;\s+schema:value "([\d.]+)"\^\^xsd:decimal ;\s+schema:unitCode "([^"]+)"/g
    ),
  ]
    .map(([, code, waarde, eenheid]) => `${code} ${Number(waarde)} ${eenheid}`)
    .sort();

/** The FEEL text of every decision, by id. */
const beslissingen = (xml) =>
  Object.fromEntries(
    [...xml.matchAll(/<decision id="([^"]+)"[\s\S]*?<text>([\s\S]*?)<\/text>/g)].map(
      ([, id, tekst]) => [id, tekst]
    )
  );

/** The version list of a publication, as the TTL App writes it, without the deployments. */
const versielijst = (ttl) => {
  const huidig = /dcat:hasCurrentVersion <[^>]*\/versions\/([\d.]+)>/.exec(ttl)?.[1];
  return [...ttl.matchAll(/versions\/([\d.]+)> a dcat:Resource ;([\s\S]*?) \.\n/g)].map(
    ([, nummer, blok]) => ({
      nummer,
      huidig: nummer === huidig,
      gepubliceerdOp: /dct:issued "([^"]+)"/.exec(blok)?.[1],
      wijziging: /adms:versionNotes "([^"]+)"@nl/.exec(blok)?.[1],
      fictief: blok.includes('adms/status/UnderDevelopment'),
    })
  );
};

describe.each(VERSIES)('version %s', (nummer) => {
  test('carries its number on the entry decision and as parameter set id', () => {
    const tags = [...dmnVan(nummer).matchAll(/<decision id="([^"]+)"[^>]*versionTag="([^"]+)"/g)];
    expect(tags.map(([, id, tag]) => [id, tag])).toEqual([['pa_prognose_2026', nummer]]);
    expect(dmnVan(nummer)).toContain(`    id: "${nummer}",`);
  });

  test('has the same parameters and values in the DMN and in the .ttl', () => {
    const parameters = parametersUitDmn(dmnVan(nummer));
    expect(parameters).toHaveLength(nummer === HUIDIG ? 31 : 32);
    expect(parametersUitTtl(ttlVan(nummer))).toEqual(parameters);
  });

  test('has a request body to test the DMN with: the inputs of Bram, as the API sends them', async () => {
    const bram = await invoer('bram', { metLijfrente: true, compleet: true });
    expect(JSON.parse(lees(`publications/${nummer}/request-body.json`))).toEqual({
      variables: alsVariabelen(bram),
    });
  });

  test('describes its concepts in words for a reader, not in the generic text of the TTL App', () => {
    const definities = [...ttlVan(nummer).matchAll(/skos:definition "([^"]+)"/g)].map(([, t]) => t);
    expect(definities.length).toBeGreaterThan(0);
    expect(definities.filter((t) => t.includes('de beslisregel'))).toEqual([]);
  });

  test('was published as the current version, with its deployment', () => {
    const ttl = ttlVan(nummer);
    expect(
      versielijst(ttl)
        .filter((v) => v.huidig)
        .map((v) => v.nummer)
    ).toEqual([nummer]);
    const [eerste] = ttl.split('a dcat:Resource ;').slice(1);
    const deployment = /cprmv:deploymentId "([^"]+)"/.exec(eerste)?.[1];
    expect(deployment).toBeDefined();
    expect(ttl.split(`cprmv:deploymentId "${deployment}"`)).toHaveLength(3);
  });

  test('names no other version as its parameter set', () => {
    const sets = [...ttlVan(nummer).matchAll(/Parameterset (\d{4}\.\d+)/g)].map(([, id]) => id);
    expect([...new Set(sets)]).toEqual([nummer]);
  });
});

test(`the DMN of ${HUIDIG} is the one in dmn/, which PA runs`, () => {
  expect(dmnVan(HUIDIG)).toBe(lees('dmn/pa_prognose_2026.dmn'));
});

describe('2026.1, the fictional earlier version', () => {
  test('differs from the current rules in the parameter set and the Zvw contribution only', () => {
    const huidig = beslissingen(dmnVan(HUIDIG));
    const eerder = beslissingen(dmnVan('2026.1'));
    expect(Object.keys(eerder)).toEqual(Object.keys(huidig));
    expect(Object.keys(eerder).filter((id) => eerder[id] !== huidig[id])).toEqual([
      'parameters_2026',
      'bijdrage_zvw',
    ]);
  });

  test('adds one parameter, with its own name for the citizen', () => {
    const huidig = parametersUitDmn(dmnVan(HUIDIG));
    expect(parametersUitDmn(dmnVan('2026.1')).filter((p) => !huidig.includes(p))).toEqual([
      'zvwVrijstelling 10000 EUR',
    ]);
    expect(dmnVan('2026.1')).toMatch(/\{ code: "zvwVrijstelling", naam: "[^"]+", waarde: 10000,/);
  });

  test('says in both files that it is fictional', () => {
    expect(dmnVan('2026.1')).toMatch(/^\s*<description>FICTIONAL/m);
    expect(ttlVan('2026.1')).toMatch(/dct:description "Fictief voorbeeld/);
  });
});

describe('the recorded list, which PA uses with a local engine', () => {
  test('has the versions in publications/, newest first', () => {
    const mappen = readdirSync(new URL('../../publications/', import.meta.url), {
      withFileTypes: true,
    })
      .filter((item) => item.isDirectory())
      .map((item) => item.name);
    expect(mappen.sort()).toEqual(VERSIES);
    expect(OPGENOMEN.map((versie) => versie.nummer)).toEqual([...VERSIES].reverse());
  });

  test('is the list in the newest publication', () => {
    expect(OPGENOMEN).toEqual(versielijst(ttlVan(HUIDIG)));
  });

  test(`has ${HUIDIG} as the current version and only 2026.1 as a fictional one`, () => {
    expect(OPGENOMEN.filter((v) => v.huidig).map((v) => v.nummer)).toEqual([HUIDIG]);
    expect(OPGENOMEN.filter((v) => v.fictief).map((v) => v.nummer)).toEqual(['2026.1']);
  });
});
