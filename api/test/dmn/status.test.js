// DMN tests for the calculation status (F12), its reasons and missing items, and the allowed
// actions in `pa_prognose_2026` (plan Task 17; spec "Decisions", F12 rules 1 to 3; D8). Every
// code the model emits must have its text in teksten.js, or the forecast answers 503.
import { beforeAll, describe, expect, test } from 'vitest';

import { ACTIES, ONTBREKEND, REDENEN } from '../../src/mock/teksten.js';
import { deploy } from './engine.js';
import {
  invoer,
  LIJFRENTE,
  metAanslag,
  metBron,
  metContext,
  metPersoon,
  testModel,
  uitkomst,
} from './invoer.js';

const SVB = 'b-3k9q';
const METABO = 'b-7m2x';
const RECYCLE_STEEL = 'b-p4tz';

beforeAll(async () => {
  await deploy('prognose', [await testModel()]);
});

const bram = (compleet = true) => invoer('bram', { metLijfrente: true, compleet });

// Every outcome of this file, so the last test can check each code has a text.
const gezien = [];
const bereken = async (inv) => {
  const uit = await uitkomst(inv);
  gezien.push(uit);
  return uit;
};

const BEDRAGEN = [
  'jaarheffing',
  'kortingen',
  'zvwVerschuldigd',
  'ingehoudenLh',
  'ingehoudenZvw',
  'ingehouden',
  'voorlopigeAanslag',
  'saldo',
  'soort',
  'saldoBedrag',
];

/** Under NIET_BEREKENBAAR no calculated amount is delivered (spec, anti-goals). */
function expectGeenBedragen(uit) {
  for (const naam of ['A', 'B', 'C']) {
    for (const veld of BEDRAGEN) expect(uit.scenarios[naam][veld], `${naam}.${veld}`).toBeNull();
  }
  for (const veld of ['extraInhoudingPerMaand', 'extraInhoudingSoort', 'extraInhoudingBedrag']) {
    expect(uit.scenarios.B[veld], `B.${veld}`).toBeNull();
  }
  for (const veld of ['termijnen', 'termijnbedrag', 'laatsteTermijn']) {
    expect(uit.scenarios.C[veld]).toBeNull();
  }
  for (const deel of [
    'F05',
    'F06',
    'F07',
    'F08',
    'arbeidskorting',
    'toepasbareKortingen',
    'zvw',
    'F09',
  ]) {
    expect(uit[deel], deel).toBeNull();
  }
}

describe('F12 berekeningsstatus: the four scenarios', () => {
  test('status: bram INDICATIEF with PARAMETERS_TE_BEVESTIGEN and BURGEROPGAVE; without confirmation also COMPLEETHEID_NIET_BEVESTIGD', async () => {
    const bevestigd = await bereken(await bram(true));
    expect(bevestigd.F12).toEqual({
      status: 'INDICATIEF',
      redenen: [{ code: 'PARAMETERS_TE_BEVESTIGEN' }, { code: 'BURGEROPGAVE' }],
      ontbrekend: [],
    });

    const open = await bereken(await bram(false));
    expect(open.F12).toEqual({
      status: 'INDICATIEF',
      redenen: [
        { code: 'PARAMETERS_TE_BEVESTIGEN' },
        { code: 'BURGEROPGAVE' },
        { code: 'COMPLEETHEID_NIET_BEVESTIGD' },
      ],
      ontbrekend: [],
    });
  });

  test('status: lh-ontbreekt NIET_BEREKENBAAR, ontbrekend [{ code: D14, bronId: Metabo }], no scenario amounts', async () => {
    const uit = await bereken(await invoer('lh-ontbreekt', { compleet: true }));
    expect(uit.F12).toEqual({
      status: 'NIET_BEREKENBAAR',
      redenen: [],
      ontbrekend: [{ code: 'D14', bronId: METABO }],
    });
    expectGeenBedragen(uit);
    // What names no amount stays: the payer B uses and the payers not counted.
    expect(uit.scenarios.B.instantie).toBe(SVB);
    expect(uit.scenarios.B.nietMeegerekend).toEqual([]);
    // F04 is delivered when only D14 or D15 is missing (plan, Task 12 deviation).
    expect(uit.F04.totaalBruto).toBe(50000);
    expect(uit.F11.aantalJa).toBe(3);
    expect(uit.standaardInstantie).toBe(SVB);
  });

  test('lhk-onbekend: INDICATIEF with the payer whose status is not known', async () => {
    const uit = await bereken(await invoer('lhk-onbekend', { compleet: true }));
    expect(uit.F12).toEqual({
      status: 'INDICATIEF',
      redenen: [
        { code: 'PARAMETERS_TE_BEVESTIGEN' },
        { code: 'LHK_ONBEKEND', bronId: RECYCLE_STEEL },
      ],
      ontbrekend: [],
    });
  });

  test('lhk-een: INDICATIEF for the parameters only', async () => {
    const uit = await bereken(await invoer('lhk-een', { compleet: true }));
    expect(uit.F12).toEqual({
      status: 'INDICATIEF',
      redenen: [{ code: 'PARAMETERS_TE_BEVESTIGEN' }],
      ontbrekend: [],
    });
  });
});

describe('F12: what is missing (rule 1) never counts as zero', () => {
  test('no income source at all: missing D05, never a zero forecast', async () => {
    const inv = { ...(await bram()), bronnen: [] };
    const uit = await bereken(inv);
    expect(uit.F12.status).toBe('NIET_BEREKENBAAR');
    expect(uit.F12.ontbrekend).toEqual([{ code: 'D05' }]);
    expectGeenBedragen(uit);
    // The request action fires for any missing item, also one about the person (rulings).
    expect(uit.acties).toEqual(['vraag-ontbrekende-gegevens-op', 'bereken-later-opnieuw']);
  });

  test('a null belastingjaar is missing', async () => {
    const uit = await bereken(metContext(await bram(), { belastingjaar: null }));
    expect(uit.F01).toBeNull();
    expect(uit.F12.status).toBe('NIET_BEREKENBAAR');
    expect(uit.F12.ontbrekend).toContainEqual({ code: 'BELASTINGJAAR' });
    expectGeenBedragen(uit);
  });

  test('missing person data (D02, D03, D04) is named, without a payer', async () => {
    const inv = metPersoon(await bram(), {
      geboortedatum: null,
      fiscaleWoonplaats: null,
      aowIngangsdatum: null,
    });
    const uit = await bereken(inv);
    expect(uit.F12.status).toBe('NIET_BEREKENBAAR');
    expect(uit.F12.ontbrekend).toEqual([{ code: 'D02' }, { code: 'D03' }, { code: 'D04' }]);
    expect(uit.acties).toEqual(['vraag-ontbrekende-gegevens-op', 'bereken-later-opnieuw']);
  });

  test('a payer item and a person item together: both named, one request action', async () => {
    const inv = metAanslag(await invoer('lh-ontbreekt', { compleet: true }), { box2: null });
    const uit = await bereken(inv);
    expect(uit.F12.status).toBe('NIET_BEREKENBAAR');
    expect(uit.F12.ontbrekend).toEqual([{ code: 'D14', bronId: METABO }, { code: 'D17' }]);
    expect(uit.acties).toEqual(['vraag-ontbrekende-gegevens-op', 'bereken-later-opnieuw']);
  });

  test('a source missing its start (D07), expected gross (D12) or Zvw (D15) is named', async () => {
    const inv = metBron(await bram(), RECYCLE_STEEL, {
      ingangsdatum: null,
      brutoVerwacht: null,
      verwachtZvw: null,
    });
    const uit = await bereken(inv);
    expect(uit.F12.status).toBe('NIET_BEREKENBAAR');
    expect(uit.F12.ontbrekend).toEqual([
      { code: 'D07', bronId: RECYCLE_STEEL },
      { code: 'D12', bronId: RECYCLE_STEEL },
      { code: 'D15', bronId: RECYCLE_STEEL },
    ]);
    expectGeenBedragen(uit);
  });

  test('a self-declared source without its realised withholding misses D14', async () => {
    const uit = await bereken(metBron(await bram(), LIJFRENTE, { ingehoudenLh: null }));
    expect(uit.F12.status).toBe('NIET_BEREKENBAAR');
    expect(uit.F12.ontbrekend).toEqual([{ code: 'D14', bronId: LIJFRENTE }]);
  });

  test("a self-declared source's expected withholding is estimated, not missing", async () => {
    const uit = await bereken(await bram());
    expect(uit.F12.ontbrekend).toEqual([]);
  });

  test('a self-declared source with nothing received yet names D14 for it, never a guess (review I3)', async () => {
    // Realised gross 0: F09 cannot scale the expected withholding, so its totals are null.
    // F12 names the source's expected withholding as missing (D14 with its bronId) instead of
    // the bare UITKOMST_ONVOLLEDIG, so the citizen is asked for it (owner, 10 December 2026).
    const inv = metBron(await bram(), LIJFRENTE, {
      brutoGerealiseerd: 0,
      brutoVerwacht: 5000,
      ingehoudenLh: 0,
      ingehoudenZvw: 0,
    });
    const uit = await bereken(inv);
    expect(uit.F12).toEqual({
      status: 'NIET_BEREKENBAAR',
      redenen: [],
      ontbrekend: [{ code: 'D14', bronId: LIJFRENTE }],
    });
    expect(uit.acties).toEqual(['vraag-ontbrekende-gegevens-op', 'bereken-later-opnieuw']);
    expectGeenBedragen(uit);
  });

  test('out of scope: NIET_BEREKENBAAR with the F01 reason, and only the advice action', async () => {
    const uit = await bereken(metPersoon(await bram(), { fiscaleWoonplaats: 'BE' }));
    expect(uit.F12.status).toBe('NIET_BEREKENBAAR');
    expect(uit.F12.redenen).toEqual([{ code: 'NIET_IN_NEDERLAND' }]);
    expect(uit.acties).toEqual(['vraag-advies-belastingdienst']);
    expectGeenBedragen(uit);
  });

  test('T12: another tax year is out of scope', async () => {
    const uit = await bereken(metContext(await bram(), { belastingjaar: 2025 }));
    expect(uit.F12.status).toBe('NIET_BEREKENBAAR');
    expect(uit.F12.redenen).toEqual([{ code: 'BELASTINGJAAR_NIET_2026' }]);
  });
});

describe('F12: optional items (rule 2) give at most INDICATIEF and are named', () => {
  test('weggelaten D17 becomes an ontbrekend item', async () => {
    const uit = await bereken(metAanslag(await bram(), { box2: null }));
    expect(uit.F04.weggelaten).toEqual(['D17']);
    expect(uit.F12.status).toBe('INDICATIEF');
    expect(uit.F12.ontbrekend).toEqual([{ code: 'D17' }]);
    expect(uit.scenarios.A.saldo).toBe(10635.49);
    expect(uit.acties).toEqual([
      'controleer-loonheffingskorting',
      'overweeg-voorlopige-aanslag',
      'vraag-ontbrekende-gegevens-op',
      'bereken-later-opnieuw',
    ]);
  });

  test('a missing provisional assessment (D22) is named and not reported as 0', async () => {
    const uit = await bereken(metAanslag(await bram(), { voorlopigeAanslag: null }));
    expect(uit.F12.status).toBe('INDICATIEF');
    expect(uit.F12.ontbrekend).toEqual([{ code: 'D22' }]);
    // Left out of the balance and delivered as null (owner, D22), in every scenario.
    expect(uit.scenarios.A.voorlopigeAanslag).toBeNull();
    expect(uit.scenarios.A.saldo).toBe(10635.49);
    expect(uit.scenarios.B.voorlopigeAanslag).toBeNull();
    expect(uit.scenarios.B.saldo).toBe(8555.97);
    // C's voorlopigeAanslag is its own new assessment: A's balance.
    expect(uit.scenarios.C).toMatchObject({
      voorlopigeAanslag: 10635.49,
      saldo: 0,
      soort: 'NIHIL',
    });
  });
});

describe('acties', () => {
  test('not the AOW age all year: the advice action, as out of scope', async () => {
    const uit = await bereken(metPersoon(await bram(), { aowIngangsdatum: '2026-03-01' }));
    expect(uit.F12.redenen).toEqual([{ code: 'AOW_NIET_HEEL_JAAR' }]);
    expect(uit.acties).toEqual(['vraag-advies-belastingdienst']);
  });

  test('acties for bram: controleer-loonheffingskorting, overweeg-voorlopige-aanslag, bereken-later-opnieuw; for lh-ontbreekt: vraag-ontbrekende-gegevens-op, bereken-later-opnieuw', async () => {
    const b = await bereken(await bram());
    expect(b.acties).toEqual([
      'controleer-loonheffingskorting',
      'overweeg-voorlopige-aanslag',
      'bereken-later-opnieuw',
    ]);
    const lh = await bereken(await invoer('lh-ontbreekt', { compleet: true }));
    expect(lh.acties).toEqual(['vraag-ontbrekende-gegevens-op', 'bereken-later-opnieuw']);
  });

  test('lhk-een: no signal, so no loonheffingskorting check', async () => {
    const uit = await bereken(await invoer('lhk-een', { compleet: true }));
    expect(uit.acties).toEqual(['overweeg-voorlopige-aanslag', 'bereken-later-opnieuw']);
  });
});

describe('texts', () => {
  test('every reason, missing item and action this file saw has its text in teksten.js', () => {
    expect(gezien.length).toBeGreaterThan(10);
    for (const uit of gezien) {
      for (const { code } of uit.F12.redenen) expect(REDENEN, code).toHaveProperty(code);
      for (const { code } of uit.F12.ontbrekend) expect(ONTBREKEND, code).toHaveProperty(code);
      for (const code of uit.acties) expect(ACTIES, code).toHaveProperty(code);
    }
  });

  test('a missing item has a text that names the payer exactly when it has a bronId', () => {
    for (const uit of gezien) {
      for (const { code, bronId } of uit.F12.ontbrekend) {
        expect(ONTBREKEND[code].length, code).toBe(bronId === undefined ? 0 : 1);
      }
    }
  });
});
