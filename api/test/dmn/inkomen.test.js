// DMN tests for the first part of `pa_prognose_2026` (plan Task 16): the parameter set,
// scope (F01), tariff group (F02), qualification of the sources (F03), withholdings with
// deduplication (F09) and taxable income (F04). Evaluated on the local Operaton (engine.js);
// the inputs come from the API's own mock (invoer.js).
import { readFile } from 'node:fs/promises';

import { beforeAll, describe, expect, test } from 'vitest';

import { PARAMETERS, REGELS } from '../../src/mock/teksten.js';
import { deploy, evaluate } from './engine.js';
import { invoer, LIJFRENTE, model } from './invoer.js';

const SVB = 'b-3k9q';
const METABO = 'b-7m2x';
const RECYCLE_STEEL = 'b-p4tz';

beforeAll(async () => {
  await deploy('inkomen', [await model()]);
});

/** Evaluates one decision of the model and returns its result. */
const beslissing = async (naam, variabelen) => (await evaluate(naam, variabelen))[naam];

const metPersoon = (inv, wijziging) => ({ ...inv, persoon: { ...inv.persoon, ...wijziging } });
const metContext = (inv, wijziging) => ({ ...inv, context: { ...inv.context, ...wijziging } });

describe('parameters_2026', () => {
  test('is parameter set 2026.1, not confirmed, in the shape of the contract', async () => {
    const p = await beslissing('parameters_2026', {});
    expect(p.id).toBe('2026.1');
    expect(p.bevestigd).toBe(false);
    for (const w of p.waarden) {
      expect(Object.keys(w).sort()).toEqual(['bronnen', 'code', 'eenheid', 'status', 'waarde']);
      expect(typeof w.waarde).toBe('number');
      expect(['EURO', 'PROCENT']).toContain(w.eenheid);
      expect(['UIT_HET_ONTWERP', 'TE_BEVESTIGEN']).toContain(w.status);
      expect(w.bronnen.length).toBeGreaterThan(0);
      for (const bron of w.bronnen) {
        expect(typeof bron.code).toBe('string');
        expect(typeof bron.titel).toBe('string');
        // `url` only where the source has a full, public address (contract).
        if ('url' in bron) expect(bron.url).toMatch(/^https:\/\//);
      }
    }
    const codes = p.waarden.map((w) => w.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  test('holds the spec values, percentages as the contract writes them', async () => {
    const p = await beslissing('parameters_2026', {});
    const waarde = Object.fromEntries(p.waarden.map((w) => [w.code, [w.waarde, w.status]]));
    expect(waarde).toMatchObject({
      eersteSchijfGrens: [38883, 'UIT_HET_ONTWERP'],
      eersteSchijfGrensVoor1946: [41123, 'UIT_HET_ONTWERP'],
      tweedeSchijfGrens: [78426, 'TE_BEVESTIGEN'],
      tariefSchijf1Aow: [17.85, 'UIT_HET_ONTWERP'],
      tariefSchijf1Belasting: [8.1, 'TE_BEVESTIGEN'],
      premieAnw: [0.1, 'TE_BEVESTIGEN'],
      premieWlz: [9.65, 'TE_BEVESTIGEN'],
      premieAow: [0, 'TE_BEVESTIGEN'],
      tariefSchijf2: [37.56, 'UIT_HET_ONTWERP'],
      tariefSchijf3: [49.5, 'UIT_HET_ONTWERP'],
      maximumPremieInkomen: [38883, 'TE_BEVESTIGEN'],
      ahkMaximum: [1556, 'UIT_HET_ONTWERP'],
      ahkAfbouwgrens: [29736, 'UIT_HET_ONTWERP'],
      ahkAfbouw: [3.195, 'UIT_HET_ONTWERP'],
      okMaximum: [2067, 'UIT_HET_ONTWERP'],
      okAfbouwgrens: [46002, 'UIT_HET_ONTWERP'],
      okAfbouw: [15, 'UIT_HET_ONTWERP'],
      aokBedrag: [540, 'UIT_HET_ONTWERP'],
      // The four bands of the arbeidskorting, functional design §3.5.
      akGrens1: [11965, 'UIT_HET_ONTWERP'],
      akPercentage1: [4.156, 'UIT_HET_ONTWERP'],
      akGrens2: [25845, 'UIT_HET_ONTWERP'],
      akBasis2: [498, 'UIT_HET_ONTWERP'],
      akPercentage2: [15.483, 'UIT_HET_ONTWERP'],
      akGrens3: [45592, 'UIT_HET_ONTWERP'],
      akBasis3: [2647, 'UIT_HET_ONTWERP'],
      akPercentage3: [0.974, 'UIT_HET_ONTWERP'],
      akBasis4: [2840, 'UIT_HET_ONTWERP'],
      akPercentage4: [3.25, 'UIT_HET_ONTWERP'],
      akGrens4: [132920, 'UIT_HET_ONTWERP'],
      zvwTarief: [4.85, 'TE_BEVESTIGEN'],
      zvwMaximum: [79409, 'TE_BEVESTIGEN'],
    });
  });

  test('has a name in teksten.js for every parameter code', async () => {
    const p = await beslissing('parameters_2026', {});
    for (const { code } of p.waarden) expect(PARAMETERS, code).toHaveProperty(code);
  });

  test('every source carries its full address', async () => {
    const p = await beslissing('parameters_2026', {});
    const adressen = {};
    for (const w of p.waarden) for (const b of w.bronnen) adressen[b.code] = b.url ?? null;
    const BD = 'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/';
    expect(adressen).toEqual({
      // The functional design is not published.
      FO: null,
      'BD-box1': `${BD}inkomstenbelasting/heffingskortingen_boxen_tarieven/boxen_en_tarieven/box_1/box_1`,
      'BD-cijfers':
        'https://download.belastingdienst.nl/belastingdienst/docs/bijlage-nieuwsbrief-loonheffingen-2026-lh2091b63fd.pdf',
      'BD-zvw': `${BD}werk_en_inkomen/zorgverzekeringswet/veranderingen-bijdrage-zvw/percentages-zvw`,
      'BD-premies': `${BD}werk_en_inkomen/sociale_verzekeringen/premies_volks_en_werknemersverzekeringen/volksverzekeringen/hoeveel_moet_u_betalen`,
      'BD-ahk': `${BD}inkomstenbelasting/heffingskortingen_boxen_tarieven/heffingskortingen/algemene_heffingskorting/tabel-algemene-heffingskorting-2026`,
      'BD-hk': 'https://www.belastingdienst.nl/wps/wcm/connect/fisin/fisin2026/heffingskortingen',
    });
  });

  // The credit split at the AOW age is derived from the rate rows, not listed (plan, Task 16
  // deviation): those rows name BD-hk, where the derivation comes from.
  test('the rate rows of the credit split name BD-hk; there is no split row', async () => {
    const p = await beslissing('parameters_2026', {});
    const bronCodes = (code) => p.waarden.find((w) => w.code === code).bronnen.map((b) => b.code);
    expect(bronCodes('tariefSchijf1Aow')).toEqual(['FO', 'BD-box1', 'BD-hk']);
    expect(bronCodes('tariefSchijf1Belasting')).toEqual(['BD-cijfers', 'BD-hk']);
    expect(bronCodes('premieAnw')).toEqual(['BD-cijfers', 'BD-hk']);
    expect(bronCodes('premieWlz')).toEqual(['BD-cijfers', 'BD-hk']);
    expect(p.waarden.filter((w) => /aandeel|verdeling|split/i.test(w.code))).toEqual([]);
  });

  // The contract example (and the fixture made from it) predates the full addresses and BD-hk;
  // Task 18 renews both from engine output. Value, unit, status and source titles must agree.
  test('agrees with the contract example on every value it lists', async () => {
    const p = await beslissing('parameters_2026', {});
    const voorbeeld = JSON.parse(
      await readFile(new URL('../fixtures/uitkomst-bram.json', import.meta.url), 'utf8')
    );
    const zonderAdres = (bronnen) => bronnen.map(({ code, titel }) => ({ code, titel }));
    for (const verwacht of voorbeeld.parameters.waarden) {
      const w = p.waarden.find((x) => x.code === verwacht.code);
      expect([w.waarde, w.eenheid, w.status], w.code).toEqual([
        verwacht.waarde,
        verwacht.eenheid,
        verwacht.status,
      ]);
      expect(
        zonderAdres(w.bronnen).filter((b) => b.code !== 'BD-hk'),
        w.code
      ).toEqual(zonderAdres(verwacht.bronnen));
    }
  });
});

describe('F01 belastingplicht_en_scope', () => {
  test('bram is within scope', async () => {
    expect(await beslissing('belastingplicht_en_scope', await invoer('bram'))).toEqual({
      binnenScope: true,
      reden: null,
    });
  });

  test('a fiscal residence outside the Netherlands is out of scope', async () => {
    const inv = metPersoon(await invoer('bram'), { fiscaleWoonplaats: 'BE' });
    expect(await beslissing('belastingplicht_en_scope', inv)).toEqual({
      binnenScope: false,
      reden: 'NIET_IN_NEDERLAND',
    });
  });

  test('T12: the model answers only for 2026', async () => {
    const inv = metContext(await invoer('bram'), { belastingjaar: 2025 });
    expect(await beslissing('belastingplicht_en_scope', inv)).toEqual({
      binnenScope: false,
      reden: 'BELASTINGJAAR_NIET_2026',
    });
  });

  test('an income type the model does not know is out of scope', async () => {
    const inv = await invoer('bram');
    inv.bronnen[0] = { ...inv.bronnen[0], type: 'WINST' };
    expect(await beslissing('belastingplicht_en_scope', inv)).toEqual({
      binnenScope: false,
      reden: 'INKOMSTENBRON_BUITEN_SCOPE',
    });
  });

  test('a missing fiscal residence gives no outcome, never a guess', async () => {
    const inv = metPersoon(await invoer('bram'), { fiscaleWoonplaats: null });
    expect(await beslissing('belastingplicht_en_scope', inv)).toBeNull();
  });

  test('every out-of-scope reason has its text in teksten.js', () => {
    for (const reden of [
      'NIET_IN_NEDERLAND',
      'BELASTINGJAAR_NIET_2026',
      'INKOMSTENBRON_BUITEN_SCOPE',
    ]) {
      expect(REGELS.F01.buiten, reden).toHaveProperty(reden);
    }
  });
});

describe('F02 tariefgroep', () => {
  test('born 1958-05-12, AOW since 2025-05-12: AOW all year, limit 38883', async () => {
    expect(await beslissing('tariefgroep', await invoer('bram'))).toEqual({
      aowHeelJaar: true,
      eersteSchijfGrens: 38883,
      tariefgroep: 'AOW',
    });
  });

  test('born 1945-12-31: first bracket limit 41123', async () => {
    const inv = metPersoon(await invoer('bram'), {
      geboortedatum: '1945-12-31',
      aowIngangsdatum: '2010-12-31',
    });
    const f02 = await beslissing('tariefgroep', inv);
    expect(f02.eersteSchijfGrens).toBe(41123);
    expect(f02.aowHeelJaar).toBe(true);
  });

  test('AOW from 2026-03-01: not the AOW age all year', async () => {
    const inv = metPersoon(await invoer('bram'), { aowIngangsdatum: '2026-03-01' });
    expect((await beslissing('tariefgroep', inv)).aowHeelJaar).toBe(false);
  });
});

describe('F03 kwalificatie_inkomstenbronnen', () => {
  test('AOW, PENSIOEN and LIJFRENTE are box 1, and not arbeidsinkomen', async () => {
    const f03 = await beslissing(
      'kwalificatie_inkomstenbronnen',
      await invoer('bram', { metLijfrente: true })
    );
    expect(f03).toEqual({
      bronnen: [
        { bronId: SVB, box: 1, arbeidsinkomen: false },
        { bronId: METABO, box: 1, arbeidsinkomen: false },
        { bronId: RECYCLE_STEEL, box: 1, arbeidsinkomen: false },
        { bronId: LIJFRENTE, box: 1, arbeidsinkomen: false },
      ],
      alleBox1: true,
    });
  });

  test('arbeidsinkomen is true only for LOON', async () => {
    const inv = await invoer('bram');
    inv.bronnen[0] = { ...inv.bronnen[0], type: 'LOON' };
    const f03 = await beslissing('kwalificatie_inkomstenbronnen', inv);
    expect(f03.bronnen.map((b) => [b.box, b.arbeidsinkomen])).toEqual([
      [1, true],
      [1, false],
      [1, false],
    ]);
  });

  test('an unknown or missing type is in no box, and then not all income is box 1', async () => {
    const inv = await invoer('bram');
    inv.bronnen[0] = { ...inv.bronnen[0], type: 'WINST' };
    inv.bronnen[1] = { ...inv.bronnen[1], type: null };
    const f03 = await beslissing('kwalificatie_inkomstenbronnen', inv);
    expect(f03.bronnen.map((b) => [b.box, b.arbeidsinkomen])).toEqual([
      [null, null],
      [null, null],
      [1, false],
    ]);
    expect(f03.alleBox1).toBe(false);
  });
});

describe('F09 voorheffingen', () => {
  // T09: the pension fund delivers Metabo's pension through the UWV Polisadministratie and
  // through a direct feed: same payer, same type, overlapping period.
  const metDubbeleAanlevering = async () => {
    const inv = await invoer('bram');
    const uwv = inv.bronnen.find((b) => b.bronId === METABO);
    inv.bronnen.push({ ...uwv, bronId: 'b-d0b1', ingangsdatum: '2026-02-01' });
    return inv;
  };

  test('T09: a double delivery counts once, the UWV record kept', async () => {
    const f09 = await beslissing('voorheffingen', await metDubbeleAanlevering());
    expect(f09.vervallen).toEqual([
      { bronId: 'b-d0b1', reden: 'DUBBELE_AANLEVERING', behoudenBronId: METABO },
    ]);
    expect(f09.bronnenNaOntdubbeling.map((b) => b.bronId)).toEqual([SVB, METABO, RECYCLE_STEEL]);
    expect(f09.totaalLh).toBe(0);
    expect(f09.totaalZvw).toBe(2425);
  });

  test('T09: the dropped record is not counted in the income either', async () => {
    const f04 = await beslissing('belastbaar_inkomen', await metDubbeleAanlevering());
    expect(f04.verzamelinkomen).toBe(50000);
    expect(f04.bronnen.map((b) => b.bronId)).toEqual([SVB, METABO, RECYCLE_STEEL]);
  });

  test('records of one payer for periods that do not overlap both count', async () => {
    const inv = await invoer('bram');
    const i = inv.bronnen.findIndex((b) => b.bronId === METABO);
    inv.bronnen[i] = { ...inv.bronnen[i], einddatum: '2026-03-31' };
    inv.bronnen.push({
      ...inv.bronnen[i],
      bronId: 'b-d0b2',
      ingangsdatum: '2026-04-01',
      einddatum: null,
    });
    const f09 = await beslissing('voorheffingen', inv);
    expect(f09.vervallen).toEqual([]);
    expect(f09.bronnenNaOntdubbeling).toHaveLength(4);
  });

  // The rule of the agreed T09 deviation: a source-delivered record goes before a
  // self-declared one, wherever it is in the list.
  test('a self-declared duplicate listed first gives way to the delivered record', async () => {
    const inv = await invoer('bram');
    const uwv = inv.bronnen.find((b) => b.bronId === METABO);
    inv.bronnen.unshift({ ...uwv, bronId: 'b-d0b3', herkomst: 'BURGER' });
    const f09 = await beslissing('voorheffingen', inv);
    expect(f09.vervallen).toEqual([
      { bronId: 'b-d0b3', reden: 'DUBBELE_AANLEVERING', behoudenBronId: METABO },
    ]);
    expect(f09.bronnenNaOntdubbeling.map((b) => b.bronId)).toEqual([SVB, METABO, RECYCLE_STEEL]);
  });

  // A: January to April, listed first; B: the whole year; C: May to December; one payer and
  // type. B overlaps both and loses to A; C overlaps only B, which is dropped, so C stays and
  // May to December is still counted.
  test('a chain of overlapping records never drops a period no kept record covers', async () => {
    const inv = await invoer('bram');
    const i = inv.bronnen.findIndex((b) => b.bronId === METABO);
    const a = { ...inv.bronnen[i], einddatum: '2026-04-30' };
    inv.bronnen[i] = a;
    inv.bronnen.push({ ...a, bronId: 'b-d0b4', einddatum: null });
    inv.bronnen.push({ ...a, bronId: 'b-d0b5', ingangsdatum: '2026-05-01', einddatum: null });
    const f09 = await beslissing('voorheffingen', inv);
    expect(f09.vervallen).toEqual([
      { bronId: 'b-d0b4', reden: 'DUBBELE_AANLEVERING', behoudenBronId: METABO },
    ]);
    expect(f09.bronnenNaOntdubbeling.map((b) => b.bronId)).toEqual([
      SVB,
      METABO,
      RECYCLE_STEEL,
      'b-d0b5',
    ]);
  });

  test("estimates a self-declared source's expected LH and Zvw from its realised part", async () => {
    const f09 = await beslissing('voorheffingen', await invoer('bram', { metLijfrente: true }));
    const lijfrente = f09.bronnenNaOntdubbeling.find((b) => b.bronId === LIJFRENTE);
    // 598 × 1650 / 3350 = 294.537…, 162.48 × 1650 / 3350 = 80.028…: to cents, half up.
    expect(lijfrente.verwachtLh).toBe(294.54);
    expect(lijfrente.verwachtZvw).toBe(80.03);
    expect(f09.aannames).toEqual([{ bronId: LIJFRENTE, code: 'VERWACHTE_INHOUDING_GESCHAT' }]);
    expect(f09.totaalLh).toBe(892.54);
    expect(f09.totaalZvw).toBe(2667.51);
    expect(f09.vervallen).toEqual([]);
  });

  test('a missing withholding is never counted as zero', async () => {
    const f09 = await beslissing('voorheffingen', await invoer('lh-ontbreekt'));
    expect(f09.totaalLh).toBeNull();
    expect(f09.totaalZvw).toBe(2425);
  });
});

describe('F04 belastbaar_inkomen', () => {
  test('bram with the lijfrente: verzamelinkomen 55000', async () => {
    const f04 = await beslissing(
      'belastbaar_inkomen',
      await invoer('bram', { metLijfrente: true })
    );
    expect(f04).toEqual({
      belastbaarInkomenBox1: 55000,
      verzamelinkomen: 55000,
      bijdrageInkomenZvw: 55000,
      totaalBruto: 55000,
      alOntvangen: 38000,
      nogVerwacht: 17000,
      bronnen: [
        { bronId: SVB, heelJaar: 12000 },
        { bronId: METABO, heelJaar: 20000 },
        { bronId: RECYCLE_STEEL, heelJaar: 18000 },
        { bronId: LIJFRENTE, heelJaar: 5000 },
      ],
      weggelaten: [],
    });
  });

  test('bram without the lijfrente: verzamelinkomen 50000', async () => {
    const f04 = await beslissing('belastbaar_inkomen', await invoer('bram'));
    expect(f04.verzamelinkomen).toBe(50000);
    expect([f04.totaalBruto, f04.alOntvangen, f04.nogVerwacht]).toEqual([50000, 34650, 15350]);
  });

  test('is delivered when only a withholding (D14) is missing', async () => {
    const f04 = await beslissing('belastbaar_inkomen', await invoer('lh-ontbreekt'));
    expect(f04.verzamelinkomen).toBe(50000);
  });

  test('a missing expected income leaves the totals unknown, never zero', async () => {
    const inv = await invoer('bram');
    inv.bronnen[1] = { ...inv.bronnen[1], brutoVerwacht: null };
    const f04 = await beslissing('belastbaar_inkomen', inv);
    expect(f04.bronnen[1]).toEqual({ bronId: METABO, heelJaar: null });
    expect([f04.totaalBruto, f04.nogVerwacht, f04.verzamelinkomen]).toEqual([null, null, null]);
    expect(f04.alOntvangen).toBe(34650);
  });

  test('a missing box 2, box 3 or deduction is left out and named', async () => {
    const inv = await invoer('bram');
    inv.aanslag = { ...inv.aanslag, box2: null, box3: 1000 };
    const f04 = await beslissing('belastbaar_inkomen', inv);
    expect(f04.verzamelinkomen).toBe(51000);
    expect(f04.weggelaten).toEqual(['D17']);
  });

  // FO T11: gross € 50.000 and € 6.000 deductions give box 1 and verzamelinkomen € 44.000.
  // The Zvw bijdrage-inkomen is taken before the deductions (owner, 10 December 2026).
  test('deductions (D19) lower box 1 and the verzamelinkomen, not the Zvw base', async () => {
    const inv = await invoer('bram');
    inv.aanslag = { ...inv.aanslag, aftrekposten: 6000 };
    const f04 = await beslissing('belastbaar_inkomen', inv);
    expect([f04.belastbaarInkomenBox1, f04.verzamelinkomen, f04.bijdrageInkomenZvw]).toEqual([
      44000, 44000, 50000,
    ]);
    expect(f04.weggelaten).toEqual([]);
  });

  test('missing deductions (D19) are named, and all three missing in D-code order', async () => {
    const inv = await invoer('bram');
    inv.aanslag = { ...inv.aanslag, aftrekposten: null };
    expect((await beslissing('belastbaar_inkomen', inv)).weggelaten).toEqual(['D19']);
    inv.aanslag = { ...inv.aanslag, box2: null, box3: null };
    const f04 = await beslissing('belastbaar_inkomen', inv);
    expect(f04.weggelaten).toEqual(['D17', 'D18', 'D19']);
    expect(f04.verzamelinkomen).toBe(50000);
  });
});
