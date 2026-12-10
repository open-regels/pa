// DMN tests for the expected balance per scenario (F10) and the multiple-loonheffingskorting
// signal (F11) in `pa_prognose_2026` (plan Task 17). Figures from the spec's "Mock data":
// Bram's worked figures for A, B and C, lhk-een's balance. Evaluated on the local Operaton.
import { beforeAll, describe, expect, test } from 'vitest';

import { deploy, evaluate } from './engine.js';
import { invoer, LIJFRENTE, metBron, metContext, testModel, uitkomst } from './invoer.js';
import { DMN_TEST_SUFFIX } from './testkopie.js';

const SVB = 'b-3k9q';
const METABO = 'b-7m2x';
const RECYCLE_STEEL = 'b-p4tz';

beforeAll(async () => {
  await deploy('prognose', [await testModel()]);
});

const centen = (bedrag) => Math.round(bedrag * 100);

/** Every scenario's breakdown adds up to its balance, in cents. */
function expectSomKlopt(s) {
  expect(centen(s.ingehouden)).toBe(centen(s.ingehoudenLh) + centen(s.ingehoudenZvw));
  expect(centen(s.saldo)).toBe(
    centen(s.jaarheffing) +
      centen(s.zvwVerschuldigd) -
      centen(s.ingehouden) -
      centen(s.voorlopigeAanslag)
  );
  expect(s.saldoBedrag).toBe(Math.abs(s.saldo));
}

const bram = () => invoer('bram', { metLijfrente: true, compleet: true });

describe('F10 verwacht_saldo: Bram (spec, Mock data)', () => {
  test('bram A: 12994.16 − 1466.12 + 2667.50 − 892.54 − 2667.51 = 10635.49, BIJBETALEN', async () => {
    const uit = await uitkomst(await bram());
    expect(uit.F05.belastingEnPremies).toBe(12994.16);
    expect(uit.scenarios.A).toEqual({
      jaarheffing: 11528.04,
      kortingen: 1466.12,
      zvwVerschuldigd: 2667.5,
      ingehoudenLh: 892.54,
      ingehoudenZvw: 2667.51,
      ingehouden: 3560.05,
      voorlopigeAanslag: 0,
      saldo: 10635.49,
      soort: 'BIJBETALEN',
      saldoBedrag: 10635.49,
    });
    expectSomKlopt(uit.scenarios.A);
    expect(uit.F09.A).toEqual({
      totaalLh: 892.54,
      totaalZvw: 2667.51,
      vervallen: [],
      aannames: [{ bronId: LIJFRENTE, code: 'VERWACHTE_INHOUDING_GESCHAT' }],
    });
  });

  test('bram B at SVB: extra 519.88 a month (274.44 + 245.44), balance 8555.97', async () => {
    const uit = await uitkomst(await bram());
    const B = uit.scenarios.B;
    expect(B.instantie).toBe(SVB);
    expect(B.extraInhoudingPerMaand).toBe(519.88);
    expect(B.ingehoudenLh).toBe(2972.06);
    expect(B.saldo).toBe(8555.97);
    expect(B.soort).toBe('BIJBETALEN');
    expect(B.jaarheffing).toBe(11528.04);
    expect(B.nietMeegerekend).toEqual([]);
    expectSomKlopt(B);
    expect(uit.F09.B.totaalLh).toBe(2972.06);
    expect(uit.F09.B.totaalZvw).toBe(2667.51);
  });

  test('bram C: 4 terms of 2658.87, last 2658.88, saldo 0 NIHIL', async () => {
    const uit = await uitkomst(await bram());
    expect(uit.scenarios.C).toMatchObject({
      jaarheffing: 11528.04,
      voorlopigeAanslag: 10635.49,
      termijnen: 4,
      termijnbedrag: 2658.87,
      laatsteTermijn: 2658.88,
      saldo: 0,
      soort: 'NIHIL',
      saldoBedrag: 0,
    });
  });

  test('without a choice, B is at the default the DMN names (SVB, O5)', async () => {
    const inv = await bram();
    expect(inv.context.scenarioBInstantie).toBeNull();
    const uit = await uitkomst(inv);
    expect(uit.standaardInstantie).toBe(SVB);
    expect(uit.scenarios.B.instantie).toBe(SVB);
  });

  test('B at Metabo: SVB withholds 17.85 % of 925 (165.11) and Recycle Steel 245.44', async () => {
    const uit = await uitkomst(metContext(await bram(), { scenarioBInstantie: METABO }));
    expect(uit.standaardInstantie).toBe(SVB);
    expect(uit.scenarios.B.instantie).toBe(METABO);
    expect(uit.scenarios.B.extraInhoudingPerMaand).toBe(410.55);
    expect(uit.scenarios.B.saldo).toBe(8993.29);
    expect(uit.scenarios.A.saldo).toBe(10635.49);
  });

  test('bram B at SVB: the extra withholding is MEER 519.88 (review I1)', async () => {
    const B = (await uitkomst(await bram())).scenarios.B;
    expect(B).toMatchObject({
      extraInhoudingPerMaand: 519.88,
      extraInhoudingSoort: 'MEER',
      extraInhoudingBedrag: 519.88,
    });
  });

  test('the annual tax is the same in every scenario', async () => {
    const uit = await uitkomst(await bram());
    const { A, B, C } = uit.scenarios;
    expect([B.jaarheffing, C.jaarheffing]).toEqual([A.jaarheffing, A.jaarheffing]);
  });
});

describe('F10 for the other scenarios', () => {
  test('lhk-een: balance 3852.54, no signal', async () => {
    const uit = await uitkomst(await invoer('lhk-een', { compleet: true }));
    expect(uit.scenarios.A.saldo).toBe(3852.54);
    expect(uit.scenarios.A.ingehoudenLh).toBe(7675.5);
    expect(uit.scenarios.A.soort).toBe('BIJBETALEN');
    expectSomKlopt(uit.scenarios.A);
    expect(uit.F11).toEqual({ aantalJa: 1, ja: [SVB], onbekend: [], signaal: false });
    // LHK already only at SVB: B changes nothing.
    expect(uit.scenarios.B.extraInhoudingPerMaand).toBe(0);
    expect(uit.scenarios.B.saldo).toBe(3852.54);
    expect(uit.scenarios.C).toMatchObject({
      termijnen: 4,
      termijnbedrag: 963.14,
      laatsteTermijn: 963.12,
    });
  });

  test('lhk-een B at Metabo: less is withheld, signed −136.81, MINDER 136.81 (review I1)', async () => {
    const inv = metContext(await invoer('lhk-een', { compleet: true }), {
      scenarioBInstantie: METABO,
    });
    const B = (await uitkomst(inv)).scenarios.B;
    expect(B).toMatchObject({
      instantie: METABO,
      extraInhoudingPerMaand: -136.81,
      extraInhoudingSoort: 'MINDER',
      extraInhoudingBedrag: 136.81,
      saldo: 4399.78,
    });
    expectSomKlopt(B);
  });

  test('lhk-een B at SVB, where the credit already is: GEEN, 0 (review I1)', async () => {
    const B = (await uitkomst(await invoer('lhk-een', { compleet: true }))).scenarios.B;
    expect(B).toMatchObject({
      instantie: SVB,
      extraInhoudingPerMaand: 0,
      extraInhoudingSoort: 'GEEN',
      extraInhoudingBedrag: 0,
    });
  });

  test('without the peildatum the extra withholding, its kind and amount are null', async () => {
    const inv = metContext(await invoer('lhk-een', { compleet: true }), { peildatum: null });
    const { verwacht_saldo: F10 } = await evaluate(`verwacht_saldo${DMN_TEST_SUFFIX}`, inv);
    expect(F10.B).toMatchObject({
      extraInhoudingPerMaand: null,
      extraInhoudingSoort: null,
      extraInhoudingBedrag: null,
    });
  });

  test('lhk-onbekend: aantalJa 2, onbekend [Recycle Steel], B nietMeegerekend contains it', async () => {
    const uit = await uitkomst(await invoer('lhk-onbekend', { compleet: true }));
    expect(uit.F11).toEqual({
      aantalJa: 2,
      ja: [SVB, METABO],
      onbekend: [RECYCLE_STEEL],
      signaal: true,
    });
    expect(uit.scenarios.B.nietMeegerekend).toEqual([RECYCLE_STEEL]);
    // Only Metabo's effect is counted: 17.85 % of 1537.50.
    expect(uit.scenarios.B.extraInhoudingPerMaand).toBe(274.44);
    // 50000: 11116.16 − (908.57 + 1467.30) = 8740.29; Zvw 2425 due and withheld.
    expect(uit.scenarios.A.saldo).toBe(8740.29);
    expect(uit.scenarios.B.saldo).toBe(7642.53);
  });

  test('bram: the signal counts 3', async () => {
    const uit = await uitkomst(await bram());
    expect(uit.F11).toEqual({
      aantalJa: 3,
      ja: [SVB, METABO, RECYCLE_STEEL],
      onbekend: [],
      signaal: true,
    });
  });

  test('a refund gives soort TERUGKRIJGEN and C gives no assessment', async () => {
    const inv = metBron(await invoer('lhk-een', { compleet: true }), SVB, { ingehoudenLh: 10000 });
    const uit = await uitkomst(inv);
    // 3852.54 − 10000: the balance is signed, its amount is not.
    expect(uit.scenarios.A.saldo).toBe(-6147.46);
    expect(uit.scenarios.A.soort).toBe('TERUGKRIJGEN');
    expect(uit.scenarios.A.saldoBedrag).toBe(6147.46);
    expectSomKlopt(uit.scenarios.A);
    expect(uit.scenarios.C).toMatchObject({
      voorlopigeAanslag: null,
      termijnen: null,
      termijnbedrag: null,
      laatsteTermijn: null,
      saldo: -6147.46,
      soort: 'TERUGKRIJGEN',
      saldoBedrag: 6147.46,
    });
    expect(uit.acties).toEqual(['bereken-later-opnieuw']);
  });

  test('a balance of exactly 0 is NIHIL', async () => {
    const inv = metBron(await invoer('lhk-een', { compleet: true }), SVB, {
      ingehoudenLh: 3852.54,
    });
    const uit = await uitkomst(inv);
    expect(uit.scenarios.A).toMatchObject({ saldo: 0, soort: 'NIHIL', saldoBedrag: 0 });
    expect(uit.scenarios.C.voorlopigeAanslag).toBeNull();
  });

  test('a provisional assessment already paid (D22) lowers the balance', async () => {
    const inv = await bram();
    inv.aanslag = { ...inv.aanslag, voorlopigeAanslag: 1000 };
    const uit = await uitkomst(inv);
    expect(uit.scenarios.A.voorlopigeAanslag).toBe(1000);
    expect(uit.scenarios.A.saldo).toBe(9635.49);
    expectSomKlopt(uit.scenarios.A);
    expect(uit.scenarios.B.saldo).toBe(7555.97);
    expectSomKlopt(uit.scenarios.B);
    // C: the new assessment is A's balance (D22 already in it), 9635.49 / 4 = 2408.8725.
    const C = uit.scenarios.C;
    expect(C).toMatchObject({
      voorlopigeAanslag: 9635.49,
      termijnen: 4,
      termijnbedrag: 2408.87,
      laatsteTermijn: 2408.88,
      saldo: 0,
      soort: 'NIHIL',
    });
    // C's fields add up with the D22 paid, which is in A's balance (see the decision).
    expect(centen(C.saldo)).toBe(
      centen(C.jaarheffing) +
        centen(C.zvwVerschuldigd) -
        centen(C.ingehouden) -
        centen(uit.scenarios.A.voorlopigeAanslag) -
        centen(C.voorlopigeAanslag)
    );
  });
});
