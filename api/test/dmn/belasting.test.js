// DMN tests for tax and credits in `pa_prognose_2026` (plan Task 17): tax box 1 (F05), the
// credits (F06 AHK, F07 OK, F08 AOK, arbeidskorting), the applicable credits and the Zvw
// contribution. Evaluated on the local Operaton (engine.js) through the entry decision, with
// inputs from the API's own mock (invoer.js).
import { beforeAll, describe, expect, test } from 'vitest';

import { deploy } from './engine.js';
import { invoer, metAanslag, metPersoon, testModel, uitkomst } from './invoer.js';

const SVB = 'b-3k9q';

beforeAll(async () => {
  await deploy('prognose', [await testModel()]);
});

/** Bram's inputs with one AOW source of `bruto` for the whole year, everything received. */
async function metInkomen(bruto) {
  const inv = await invoer('bram', { compleet: true });
  const svb = inv.bronnen.find((b) => b.bronId === SVB);
  return { ...inv, bronnen: [{ ...svb, brutoGerealiseerd: bruto, brutoVerwacht: 0 }] };
}

describe('F06 and F07: golden values (spec, "Golden values"; D7)', () => {
  test.each([
    [29000, 1556.0, 2067.0],
    [50000, 908.57, 1467.3],
    [55000, 748.82, 717.3],
    [60000, 589.07, 0.0],
  ])('golden values at %d', async (v, ahk, ok) => {
    const uit = await uitkomst(await metInkomen(v));
    expect(uit.F04.verzamelinkomen).toBe(v);
    expect([uit.F06.nominaal, uit.F07.nominaal]).toEqual([ahk, ok]);
  });
});

describe('F05 belasting_box1', () => {
  test('bram with the lijfrente: 38883 × 17.85 % + 16117 × 37.56 % = 12994.16, split', async () => {
    const uit = await uitkomst(await invoer('bram', { metLijfrente: true }));
    // Premium part 9.75 % × 38883 = 3791.09; the tax part is the rest; the total is the sum
    // of the two rounded parts.
    expect(uit.F05).toEqual({
      belastingEnPremies: 12994.16,
      belastingdeel: 9203.07,
      premiedeel: 3791.09,
    });
  });

  test('born 1945-12-31: first bracket limit 41123 in F05', async () => {
    const inv = metPersoon(await invoer('bram', { metLijfrente: true }), {
      geboortedatum: '1945-12-31',
      aowIngangsdatum: '2010-12-31',
    });
    const uit = await uitkomst(inv);
    // 41123 × 17.85 % + 13877 × 37.56 % = 7340.4555 + 5212.2012 = 12552.6567.
    expect(uit.F02.eersteSchijfGrens).toBe(41123);
    expect(uit.F05.belastingEnPremies).toBe(12552.66);
    expect(uit.F05.premiedeel).toBe(3791.09);
    expect(uit.F05.belastingdeel).toBe(8761.57);
  });

  test('income above the second bracket limit pays the third rate', async () => {
    const uit = await uitkomst(await metInkomen(100000));
    // 38883 × 17.85 % + 39543 × 37.56 % + 21574 × 49.5 % = 6940.6155 + 14852.3508 + 10679.13.
    expect(uit.F05.belastingEnPremies).toBe(32472.1);
  });

  test('not the AOW age all year: no tax computed, never at a guessed rate', async () => {
    const inv = metPersoon(await invoer('bram'), { aowIngangsdatum: '2026-03-01' });
    const uit = await uitkomst(inv);
    expect(uit.F12.status).toBe('NIET_BEREKENBAAR');
    expect(uit.F12.redenen).toEqual([{ code: 'AOW_NIET_HEEL_JAAR' }]);
    expect(uit.F05).toBeNull();
  });
});

describe('F08 alleenstaandeouderenkorting', () => {
  test('T10: aowNormAlleenstaande true gives AOK 540; null gives 0 and INDICATIEF', async () => {
    const basis = await invoer('lhk-een', { compleet: true });

    const alleen = await uitkomst(metPersoon(basis, { aowNormAlleenstaande: true }));
    expect(alleen.F08.nominaal).toBe(540);
    expect(alleen.toepasbareKortingen.nominaal).toBe(2006.12);

    const samen = await uitkomst(metPersoon(basis, { aowNormAlleenstaande: false }));
    expect(samen.F08.nominaal).toBe(0);
    expect(samen.F12.ontbrekend).toEqual([]);

    const onbekend = await uitkomst(metPersoon(basis, { aowNormAlleenstaande: null }));
    expect(onbekend.F08.nominaal).toBe(0);
    expect(onbekend.F12.status).toBe('INDICATIEF');
    expect(onbekend.F12.ontbrekend).toEqual([{ code: 'D21' }]);
  });
});

describe('arbeidskorting', () => {
  test('0 without arbeidsinkomen', async () => {
    const uit = await uitkomst(await invoer('bram', { metLijfrente: true }));
    expect(uit.arbeidskorting.nominaal).toBe(0);
  });

  test.each([
    // FO §3.5, the four bands at the AOW age.
    [10000, 415.6], // 4.156 % × 10000
    [20000, 1742.06], // 498 + 15.483 % × 8035 = 1742.05905
    [30000, 2687.47], // 2647 + 0.974 % × 4155 = 2687.4697
    [50000, 2696.74], // 2840 − 3.25 % × 4408 = 2696.74
    [140000, 0],
  ])('on arbeidsinkomen %d: %d', async (loon, ak) => {
    const inv = await invoer('bram', { compleet: true });
    const svb = inv.bronnen.find((b) => b.bronId === SVB);
    inv.bronnen = [
      ...inv.bronnen,
      {
        ...svb,
        bronId: 'b-l00n',
        inhoudingsplichtigeId: 'P9',
        type: 'LOON',
        lhkStatus: 'NEE',
        brutoGerealiseerd: loon,
        brutoVerwacht: 0,
      },
    ];
    const uit = await uitkomst(inv);
    expect(uit.arbeidskorting.nominaal).toBe(ak);
  });
});

describe('toepasbare_heffingskortingen', () => {
  test('bram: nominal 1466.12, all applicable, split 8.10 / 17.85 and 9.75 / 17.85', async () => {
    const uit = await uitkomst(await invoer('bram', { metLijfrente: true }));
    // 1466.12 × 8.10 / 17.85 = 665.2982… → 665.30; the premium part is the rest.
    expect(uit.toepasbareKortingen).toEqual({
      nominaal: 1466.12,
      nominaalBelastingdeel: 665.3,
      nominaalPremiedeel: 800.82,
      toepasbaarBelastingdeel: 665.3,
      toepasbaarPremiedeel: 800.82,
      toepasbaar: 1466.12,
    });
  });

  test('a part is never more than the tax of that part', async () => {
    // € 5.000: tax part 8.10 % × 5000 = 405, premium part 9.75 % × 5000 = 487.50. AHK and
    // OK are at their maximum (3623): 1644.03 tax part, 1978.97 premium part.
    const uit = await uitkomst(await metInkomen(5000));
    expect(uit.F05).toEqual({ belastingEnPremies: 892.5, belastingdeel: 405, premiedeel: 487.5 });
    expect(uit.toepasbareKortingen.nominaal).toBe(3623);
    expect(uit.toepasbareKortingen.toepasbaarBelastingdeel).toBe(405);
    expect(uit.toepasbareKortingen.toepasbaarPremiedeel).toBe(487.5);
    expect(uit.toepasbareKortingen.toepasbaar).toBe(892.5);
    expect(uit.scenarios.A.jaarheffing).toBe(0);
  });
});

describe('bijdrage_zvw', () => {
  test('bram: 4.85 % × 55000 = 2667.50', async () => {
    const uit = await uitkomst(await invoer('bram', { metLijfrente: true }));
    expect(uit.zvw.verschuldigd).toBe(2667.5);
  });

  test('at most the maximum bijdrage-inkomen: 4.85 % × 79409 = 3851.34', async () => {
    const uit = await uitkomst(await metInkomen(100000));
    expect(uit.zvw.verschuldigd).toBe(3851.34);
  });

  test('taken before the deductions (D19)', async () => {
    const inv = metAanslag(await invoer('bram'), { aftrekposten: 6000 });
    const uit = await uitkomst(inv);
    // 4.85 % × 50000, not × 44000.
    expect(uit.zvw.verschuldigd).toBe(2425);
    expect(uit.F04.verzamelinkomen).toBe(44000);
  });
});
