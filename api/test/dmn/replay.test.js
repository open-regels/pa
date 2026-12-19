// Replay of stored traces (plan Task 18; spec "The trace"). A stored trace holds the complete
// decision input; rebuilt from the trace alone (`invoerUitSpoor`) and evaluated again, it must
// give the same rule rows, status, parameter set and calculation id (computed with the stored
// version, as when it was made). Two replays:
//
// - on the stored `regelversie.definitieId`: the proof that the trace alone suffices to
//   reproduce the calculation. Skipped on an engine that does not know that definition (a
//   fresh one, as in CI);
// - on the current model in `dmn/`, which this file deploys as `pa-dmn-test-replay` under the
//   DMN tests' own decision keys (`pa_prognose_2026_dmntest`, testkopie.js; never the
//   production key, review I2): a change to the model that changes a result fails here, locally
//   as in CI. The contract's getPrognose trace examples are replayed the same way.
//
// So a stored trace's `regelversie` names `beslissing` `pa_prognose_2026` (the trace's own,
// fixed) with the version and definition id of that test deployment.
//
// The traces in traces/*.json, the fixtures in ../fixtures/uitkomst-*.json and the trace
// examples of getPrognose in ../../openapi.yaml are engine output, made together by this file
// and never by hand. A normal run only reads them. After a deliberate change of the model, the
// inputs or the texts, renew all of them with one command, from `api/`, and review the diff:
//
//   UPDATE_TRACES=1 npx vitest run --config vitest.dmn.config.js test/dmn/replay.test.js
//
// Each scenario is the input the API's own tests send (src/resources/prognoses.test.js): Bram
// after the walkthrough (his lijfrente added, the list confirmed), the others as the mock gives
// them. The contract examples are Bram, Bram without a known provisional assessment (D22 null,
// which the mock cannot give), lhk-onbekend and lh-ontbreekt, made with the API tests' decision version
// (test/api.js, REGELVERSIE) and a fixed time.
import { readFile, writeFile } from 'node:fs/promises';

import { beforeAll, describe, expect, test } from 'vitest';
import { stringify } from 'yaml';

import { evaluateDefinition, OperatonError } from '../../src/operaton/client.js';
import { alsVariabelen } from '../../src/operaton/invoer.js';
import { OPGENOMEN } from '../../src/regels/opgenomen.js';
import { berekenPrognose } from '../../src/rekenen/prognose.js';
import { berekeningId, invoerUitSpoor, regelRijen } from '../../src/rekenen/spoor.js';
import { spoorTeksten } from '../../src/resources/prognoses.js';
import { verzamelGegevens } from '../../src/sources/gegevens.js';
import { REGELVERSIE } from '../api.js';
import { compileSchema, contract, examplesFor } from '../contract.js';
import { deploy, huidigeDefinitie, localConfig } from './engine.js';
import { sandbox, TEST_ENTRY, testModel } from './invoer.js';
import { vergelijkUitkomst } from './vergelijk.js';

const BESLISSING = 'pa_prognose_2026';
const VERNIEUW =
  'UPDATE_TRACES=1 npx vitest run --config vitest.dmn.config.js test/dmn/replay.test.js (in api/)';

const SPOREN = {
  bram: { scenario: 'bram', opties: { metLijfrente: true, compleet: true } },
  'lhk-een': { scenario: 'lhk-een', opties: {} },
  'lhk-onbekend': { scenario: 'lhk-onbekend', opties: {} },
  'lh-ontbreekt': { scenario: 'lh-ontbreekt', opties: {} },
  // Bram adds a lijfrente of which nothing is received yet (review I3), as
  // src/resources/prognoses.test.js enters it: brutoJaar 5000, alOntvangen 0, nothing withheld.
  'lijfrente-niets-ontvangen': {
    scenario: 'bram',
    opties: {
      metLijfrente: true,
      lijfrente: { brutoGerealiseerd: 0, brutoVerwacht: 5000, ingehoudenLh: 0, ingehoudenZvw: 0 },
    },
  },
};
const NAMEN = Object.keys(SPOREN);

// The getPrognose 200 examples with a trace: how each input is made.
const VOORBEELDEN = {
  bram: { scenario: 'bram', opties: { metLijfrente: true, compleet: true } },
  'voorlopige-aanslag-onbekend': {
    scenario: 'bram',
    opties: { metLijfrente: true, compleet: true },
    zonderD22: true,
  },
  // LHK_ONBEKEND with its bronId, signaal.aanvulling and scenario B's nietMeegerekend (R21;
  // review M2).
  'lhk-onbekend': { scenario: 'lhk-onbekend', opties: {} },
  'lh-ontbreekt': { scenario: 'lh-ontbreekt', opties: {} },
};
const VOORBEELD_TIJD = '2026-12-10T09:30:00Z';

const CONTRACT = new URL('../../openapi.yaml', import.meta.url);
const spoorBestand = (naam) => new URL(`./traces/${naam}.json`, import.meta.url);
const fixtureBestand = (naam) => new URL(`../fixtures/uitkomst-${naam}.json`, import.meta.url);
const lees = async (url) => JSON.parse(await readFile(url, 'utf8'));

let huidig;
// What a stored trace says about the version, besides the engine's own number and id.
const { nummer, fictief } = OPGENOMEN.find((versie) => versie.huidig);

// ---------------------------------------------------------------------------------------------
// Renewal (UPDATE_TRACES=1 only)

/** Writes a file formatted as the repository's Prettier configuration says. */
async function schrijfOpgemaakt(url, tekst) {
  const prettier = await import('prettier');
  const pad = url.pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const opties = (await prettier.resolveConfig(pad)) ?? {};
  await writeFile(url, await prettier.format(tekst, { ...opties, filepath: pad }));
}

const gegevensVoor = async ({ scenario, opties, zonderD22 = false }) => {
  const gegevens = await verzamelGegevens(scenario, sandbox(opties));
  if (zonderD22) {
    gegevens.aanslag.voorlopigeAanslag = null;
    gegevens.herkomst['aanslag.voorlopigeAanslag'].waarde = null;
  }
  return gegevens;
};

/** The result and trace of the current model, the trace naming `regelversie`. */
async function bereken(gegevens, { regelversie = huidig, nu } = {}) {
  const client = {
    evaluatePrognose: async (variabelen) => ({
      uitkomst: await evaluateDefinition(variabelen, huidig.definitieId, localConfig()),
      regelversie,
    }),
  };
  return berekenPrognose(gegevens, {}, { client, teksten: spoorTeksten(gegevens.bronnen), nu });
}

/** The trace as YAML at the depth of an example's `spoor:` key; the parameter set anchored once. */
function alsYaml(spoor, anker) {
  const opties = { version: '1.1', lineWidth: 0, singleQuote: true };
  const kopie = structuredClone(spoor);
  const waarden = kopie.parameterset.waarden;
  kopie.parameterset.waarden = 'WAARDEN';
  const waardenTekst = stringify(waarden, opties)
    .trimEnd()
    .split('\n')
    .map((regel) => `    ${regel}`)
    .join('\n');
  return stringify(kopie, opties)
    .replace(
      'waarden: WAARDEN',
      anker ? `waarden: &parameterwaarden\n${waardenTekst}` : 'waarden: *parameterwaarden'
    )
    .trimEnd()
    .split('\n')
    .map((regel) => ' '.repeat(22) + regel)
    .join('\n');
}

/** Replaces the `spoor:` block of each getPrognose example in the contract. */
async function vernieuwVoorbeelden() {
  let regels = (await readFile(CONTRACT, 'utf8')).split(/\r?\n/);
  const begin = regels.indexOf('      operationId: getPrognose');
  let eerste = true;
  for (const [naam, invoer] of Object.entries(VOORBEELDEN)) {
    const { spoor } = await bereken(await gegevensVoor(invoer), {
      regelversie: REGELVERSIE,
      nu: () => VOORBEELD_TIJD,
    });
    const kop = regels.indexOf(`                ${naam}:`, begin);
    const start = regels.findIndex((r, i) => i > kop && r === '                    spoor:');
    if (kop < 0 || start < 0) throw new Error(`No trace example ${naam} in the contract`);
    let eind = start + 1;
    while (eind < regels.length && regels[eind].startsWith(' '.repeat(22))) eind++;
    regels = [
      ...regels.slice(0, start + 1),
      ...alsYaml(spoor, eerste).split('\n'),
      ...regels.slice(eind),
    ];
    eerste = false;
  }
  await schrijfOpgemaakt(CONTRACT, regels.join('\n'));
}

/** Renews every trace, fixture and contract example from the current model. */
async function vernieuw() {
  for (const [naam, invoer] of Object.entries(SPOREN)) {
    const { uitkomst, spoor } = await bereken(await gegevensVoor(invoer));
    await schrijfOpgemaakt(spoorBestand(naam), JSON.stringify(spoor, null, 2));
    await schrijfOpgemaakt(fixtureBestand(naam), JSON.stringify(uitkomst, null, 2));
  }
  await vernieuwVoorbeelden();
}

// ---------------------------------------------------------------------------------------------
// Replay

/**
 * Evaluates a definition; undefined when the engine does not know it. The current model's result
 * is compared with edge-rule-engine's; an older definition holds another model and is not.
 */
async function evalueerVersie(variabelen, definitieId) {
  let uitkomst;
  try {
    uitkomst = await evaluateDefinition(variabelen, definitieId, localConfig());
  } catch (error) {
    if (error instanceof OperatonError && error.status === 404) return undefined;
    throw error;
  }
  if (definitieId === huidig.definitieId) {
    vergelijkUitkomst(TEST_ENTRY, variabelen, { [BESLISSING]: uitkomst });
  }
  return uitkomst;
}

const zonderTekst = (lijst) =>
  lijst.map(({ code, bronId }) => (bronId ? { code, bronId } : { code }));
const zonderNaam = (waarden) =>
  waarden.map((w) => {
    const rest = { ...w };
    delete rest.naam;
    return rest;
  });
const rijenVan = (spoor) =>
  spoor.tussenresultaten.map(({ regel, beslissing, uitkomst }) => ({
    regel,
    beslissing,
    uitkomst,
  }));

/** What a replay compares: the rows, the status, the parameter set and the id. */
const vergelijkbaar = (uitkomst, invoer, regelversie) => ({
  tussenresultaten: regelRijen(uitkomst),
  status: {
    code: uitkomst.F12.status,
    redenen: uitkomst.F12.redenen,
    ontbrekend: uitkomst.F12.ontbrekend,
  },
  parameterset: uitkomst.parameters,
  berekeningId: berekeningId(invoer, regelversie, uitkomst.parameters.id),
});
const opgeslagen = (spoor) => ({
  tussenresultaten: rijenVan(spoor),
  status: {
    code: spoor.status.code,
    redenen: zonderTekst(spoor.status.redenen),
    ontbrekend: zonderTekst(spoor.status.ontbrekend),
  },
  parameterset: { ...spoor.parameterset, waarden: zonderNaam(spoor.parameterset.waarden) },
  berekeningId: spoor.berekeningId,
});

/** Replays a trace on a definition; undefined when the engine does not know the definition. */
async function replay(spoor, definitieId) {
  const invoer = invoerUitSpoor(spoor.invoer);
  const uitkomst = await evalueerVersie(alsVariabelen(invoer), definitieId);
  return uitkomst && vergelijkbaar(uitkomst, invoer, spoor.regelversie);
}

const ANDERS = (wat) =>
  `The model in dmn/ gives another result for ${wat} than when it was made. If the change is ` +
  `deliberate, renew the traces, fixtures and contract examples: ${VERNIEUW}`;

beforeAll(async () => {
  await deploy('replay', [await testModel()]);
  huidig = {
    nummer,
    huidig: true,
    fictief,
    ...(await huidigeDefinitie('replay', TEST_ENTRY)),
  };
  if (process.env.UPDATE_TRACES === '1') await vernieuw();
});

describe('stored traces', () => {
  const validate = compileSchema(contract.components.schemas.Spoor);

  test.each(NAMEN)('%s is a trace the contract accepts, made from its fixture', async (naam) => {
    const spoor = await lees(spoorBestand(naam));
    expect(validate(spoor), JSON.stringify(validate.errors, null, 2)).toBe(true);
    // The fixture the API tests use is the engine's result of this very trace.
    expect(regelRijen(await lees(fixtureBestand(naam)))).toEqual(rijenVan(spoor));
  });

  test('under NIET_BEREKENBAAR the trace has no rows F04 to F10, and every input', async () => {
    const spoor = await lees(spoorBestand('lh-ontbreekt'));
    expect(spoor.status.code).toBe('NIET_BEREKENBAAR');
    expect(spoor.tussenresultaten.map((r) => r.regel)).toEqual(['F01', 'F02', 'F03', 'F11', 'F12']);
    const d14 = spoor.invoer.find((i) => i.gegeven === 'D14' && i.bronId === 'b-7m2x');
    expect(d14.waarde).toBeNull();
  });
});

describe('replay on the stored definition: the trace alone reproduces the calculation', () => {
  test.for(NAMEN)('%s', async (naam, context) => {
    const spoor = await lees(spoorBestand(naam));
    const nu = await replay(spoor, spoor.regelversie.definitieId);
    if (nu === undefined) {
      context.skip(`this engine does not know ${spoor.regelversie.definitieId}`);
      return;
    }
    expect(nu).toEqual(opgeslagen(spoor));
  });
});

describe('replay on the current model in dmn/', () => {
  test.each(NAMEN)('trace %s', async (naam) => {
    const spoor = await lees(spoorBestand(naam));
    expect(await replay(spoor, huidig.definitieId), ANDERS(`trace ${naam}`)).toEqual(
      opgeslagen(spoor)
    );
  });

  // Guards every trace example of the contract, also voorlopige-aanslag-onbekend, whose input
  // (D22 null) no API test can send.
  test.each(Object.keys(VOORBEELDEN))('contract example %s', async (naam) => {
    const { spoor } = examplesFor('getPrognose', 200)[naam];
    expect(spoor.regelversie).toEqual({ beslissing: BESLISSING, ...REGELVERSIE });
    expect(await replay(spoor, huidig.definitieId), ANDERS(`contract example ${naam}`)).toEqual(
      opgeslagen(spoor)
    );
  });

  test('voorlopige-aanslag-onbekend is Bram with D22 null', async () => {
    const { spoor } = examplesFor('getPrognose', 200)['voorlopige-aanslag-onbekend'];
    const { spoor: bram } = examplesFor('getPrognose', 200).bram;
    const invoer = invoerUitSpoor(spoor.invoer);
    expect(invoer).toEqual({
      ...invoerUitSpoor(bram.invoer),
      aanslag: { ...invoerUitSpoor(bram.invoer).aanslag, voorlopigeAanslag: null },
    });
    expect(spoor.status.ontbrekend.map((o) => o.code)).toEqual(['D22']);
  });

  test('a changed input does not replay to the stored id', async () => {
    const spoor = await lees(spoorBestand('bram'));
    const item = spoor.invoer.find((i) => i.gegeven === 'D11' && i.bronId === 'b-3k9q');
    item.waarde += 0.01;
    const invoer = invoerUitSpoor(spoor.invoer);
    expect(berekeningId(invoer, spoor.regelversie, spoor.parameterset.id)).not.toBe(
      spoor.berekeningId
    );
  });
});
