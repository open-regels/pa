import { describe, expect, it } from 'vitest';

import { compileSchema, contract } from '../../test/contract.js';
import { fixtureUitkomst, testTeksten, voorbeeldUitkomst } from '../../test/uitkomst.js';
import { SCENARIO_NAMEN } from '../mock/scenarios.js';
import { alsVariabelen, metInstantie, toInvoer, toVariables } from '../operaton/invoer.js';
import { verzamelGegevens } from '../sources/gegevens.js';
import { berekeningId, invoerUitSpoor, maakSpoor, regelRijen } from './spoor.js';

const LIJFRENTE = 'b-9fwd';
const METABO = 'b-7m2x';
const RECYCLE = 'b-p4tz';
const BEREKEND_OP = '2026-12-10T10:30:00+01:00';
const REGELVERSIE = {
  nummer: '2026.2',
  huidig: true,
  fictief: false,
  versie: 3,
  definitieId: 'pa_prognose_2026:3:4c2e9a71',
};
const VERSIE_3 = { nummer: '2026.2', versie: 3 };
const PAYER_IDS = /LH-FICT|BURGER-b-|inhoudingsplichtige/;

const sandboxMetLijfrente = () => ({
  lijfrentes: [
    {
      bronId: LIJFRENTE,
      naam: 'Lijfrente — Verzekeraar Zekerheid',
      uitvoerder: 'Verzekeraar Zekerheid',
      type: 'LIJFRENTE',
      lhkStatus: 'NEE',
      brutoGerealiseerd: 3350,
      brutoVerwacht: 1650,
      ingehoudenLh: 598,
      ingehoudenZvw: 162.48,
    },
  ],
  compleetBevestigd: true,
  lhkAntwoorden: {},
});

const spoorVoor = async ({
  scenario = 'bram',
  instantie,
  uitkomst = voorbeeldUitkomst(),
  teksten = testTeksten,
} = {}) => {
  const gegevens = metInstantie(await verzamelGegevens(scenario, sandboxMetLijfrente()), {
    instantie,
  });
  return maakSpoor({
    gegevens,
    invoer: toInvoer(gegevens, { instantie }),
    uitkomst,
    regelversie: REGELVERSIE,
    berekendOp: BEREKEND_OP,
    teksten,
  });
};

const validate = compileSchema(contract.components.schemas.Spoor);
const item = (spoor, gegeven, bronId) =>
  spoor.invoer.find((i) => i.gegeven === gegeven && i.bronId === bronId);

describe('maakSpoor', () => {
  it('produces a trace the contract accepts', async () => {
    const spoor = await spoorVoor();
    expect(validate(spoor), JSON.stringify(validate.errors, null, 2)).toBe(true);
  });

  it('heads the trace with the id, time, year and decision version', async () => {
    const spoor = await spoorVoor();
    expect(spoor.berekeningId).toMatch(/^pa-2026-[0-9a-f]{8}$/);
    expect(spoor.berekendOp).toBe(BEREKEND_OP);
    expect(spoor.belastingjaar).toBe(2026);
    expect(spoor.regelversie).toEqual({ beslissing: 'pa_prognose_2026', ...REGELVERSIE });
  });

  it('takes a name the decision gives a parameter before the one in the texts', async () => {
    const uitkomst = voorbeeldUitkomst();
    const naam = 'Bijdrage Zvw, vrijstelling (bedacht)';
    uitkomst.parameters.waarden[0] = { ...uitkomst.parameters.waarden[0], code: 'nieuw', naam };
    const gevraagd = [];
    const teksten = {
      ...testTeksten,
      parameter: (code) => {
        gevraagd.push(code);
        return `naam ${code}`;
      },
    };
    const { parameterset } = await spoorVoor({ uitkomst, teksten });
    expect(parameterset.waarden[0].naam).toBe(naam);
    expect(gevraagd).not.toContain('nieuw');
    expect(parameterset.waarden[1].naam).toBe(`naam ${uitkomst.parameters.waarden[1].code}`);
  });

  it('takes the parameter set from the result, with the names from the texts', async () => {
    const uitkomst = voorbeeldUitkomst();
    const { parameterset } = await spoorVoor({ uitkomst });
    expect(parameterset.id).toBe('2026.2');
    expect(parameterset.bevestigd).toBe(false);
    expect(parameterset.waarden).toHaveLength(uitkomst.parameters.waarden.length);
    expect(parameterset.waarden[0]).toEqual({
      code: 'eersteSchijfGrens',
      naam: 'naam eersteSchijfGrens',
      waarde: 38883,
      eenheid: 'EURO',
      // The functional design is not published: no url at all.
      bronnen: [
        { code: 'FO', titel: 'Integraal functioneel ontwerp MVP PersoonlijkeAssistent v0.2' },
        {
          code: 'BD-box1',
          titel: 'Belastingdienst, Box 1',
          url: 'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/boxen_en_tarieven/box_1/box_1',
        },
      ],
      status: 'UIT_HET_ONTWERP',
    });
  });

  it('leaves out a url the decision gives as null, never url: null', async () => {
    const uitkomst = voorbeeldUitkomst();
    uitkomst.parameters.waarden[0].bronnen[1].url = null;
    const { parameterset } = await spoorVoor({ uitkomst });
    expect(parameterset.waarden[0].bronnen[1]).toEqual({
      code: 'BD-box1',
      titel: 'Belastingdienst, Box 1',
    });
  });

  it('lists each input with its data item code, source and origin', async () => {
    const spoor = await spoorVoor();
    expect(spoor.invoer[0]).toEqual({
      gegeven: 'D02',
      omschrijving: 'omschrijving D02',
      waarde: '1958-05-12',
      eenheid: 'DATUM',
      bron: 'BRP',
      herkomst: 'BRON',
      peildatum: '2026-08-31',
    });
    expect(item(spoor, 'D14', METABO)).toEqual({
      gegeven: 'D14',
      omschrijving: 'omschrijving D14',
      bronId: METABO,
      waarde: 0,
      eenheid: 'EURO',
      bron: 'UWV Polisadministratie',
      herkomst: 'BRON',
      peildatum: '2026-08-31',
    });
    expect(item(spoor, 'verwachtZvw', METABO).waarde).toBe(298.27);
    expect(item(spoor, 'D07', METABO)).toBeDefined();
    expect(item(spoor, 'compleetBevestigd')).toMatchObject({ waarde: true, herkomst: 'BURGER' });
    expect(item(spoor, 'belastingjaar')).toMatchObject({ waarde: 2026, herkomst: 'BRON' });
  });

  it('marks what the citizen entered as BURGER, without a source name', async () => {
    const spoor = await spoorVoor();
    expect(item(spoor, 'D14', LIJFRENTE)).toEqual({
      gegeven: 'D14',
      omschrijving: 'omschrijving D14',
      bronId: LIJFRENTE,
      waarde: 598,
      eenheid: 'EURO',
      herkomst: 'BURGER',
      peildatum: '2026-08-31',
    });
  });

  it('shows a missing value as null, never as 0 and never left out', async () => {
    const spoor = await spoorVoor({ scenario: 'lh-ontbreekt' });
    expect(item(spoor, 'D14', METABO)).toEqual({
      gegeven: 'D14',
      omschrijving: 'omschrijving D14',
      bronId: METABO,
      waarde: null,
      eenheid: 'EURO',
      bron: 'UWV Polisadministratie',
      herkomst: 'BRON',
      peildatum: '2026-08-31',
    });
    // The citizen's lijfrente has no expected withholdings: F09 estimates them.
    expect(item(spoor, 'verwachtLh', LIJFRENTE)).toMatchObject({
      waarde: null,
      herkomst: 'BURGER',
    });
    expect(validate(spoor), JSON.stringify(validate.errors, null, 2)).toBe(true);
  });

  it('shows each source’s payer as its alias, D09', async () => {
    const spoor = await spoorVoor();
    expect(item(spoor, 'D09', METABO)).toEqual({
      gegeven: 'D09',
      omschrijving: 'omschrijving D09',
      bronId: METABO,
      waarde: 'P2',
      eenheid: 'CODE',
      waardeTekst: `waarde D09 P2 ${METABO}`,
      bron: 'UWV Polisadministratie',
      herkomst: 'BRON',
      peildatum: '2026-08-31',
    });
    expect(item(spoor, 'D09', LIJFRENTE)).toMatchObject({ waarde: 'P3', herkomst: 'BURGER' });
  });

  it('passes a null decision outcome through as null', async () => {
    const uitkomst = voorbeeldUitkomst();
    uitkomst.scenarios = null;
    uitkomst.F08 = null;
    const spoor = await spoorVoor({ uitkomst });
    const rij = (regel) => spoor.tussenresultaten.find((r) => r.regel === regel);
    expect(rij('F10').uitkomst).toBeNull();
    expect(rij('F08').uitkomst).toBeNull();
    expect(validate(spoor), JSON.stringify(validate.errors, null, 2)).toBe(true);
  });

  it('records a chosen scenario B instance as the citizen’s choice', async () => {
    const spoor = await spoorVoor({ instantie: RECYCLE });
    expect(item(spoor, 'scenarioBInstantie')).toMatchObject({
      waarde: RECYCLE,
      herkomst: 'BURGER',
    });
  });

  // Task 30a, contract 1.3.0: the unit is the API's knowledge of each input, never read from
  // the value, so a missing value has the same unit as a given one.
  const EENHEDEN = {
    D02: 'DATUM',
    D03: 'LAND',
    D04: 'DATUM',
    D20: 'JA_NEE',
    D21: 'JA_NEE',
    D17: 'EURO',
    D18: 'EURO',
    D19: 'EURO',
    D22: 'EURO',
    D06: 'CODE',
    D07: 'DATUM',
    D08: 'DATUM',
    D09: 'CODE',
    D10: 'CODE',
    D11: 'EURO',
    D12: 'EURO',
    D13: 'EURO',
    D14: 'EURO',
    D15: 'EURO',
    verwachtLh: 'EURO',
    verwachtZvw: 'EURO',
    belastingjaar: 'JAAR',
    peildatum: 'DATUM',
    compleetBevestigd: 'JA_NEE',
    scenarioBInstantie: 'CODE',
  };

  it.each(['bram', 'lh-ontbreekt'])('gives every input of %s its unit', async (scenario) => {
    const spoor = await spoorVoor({ scenario });
    for (const { gegeven, eenheid } of spoor.invoer) {
      expect(eenheid, gegeven).toBe(EENHEDEN[gegeven]);
    }
    expect(new Set(spoor.invoer.map((i) => i.gegeven))).toEqual(new Set(Object.keys(EENHEDEN)));
  });

  // Owner, 11 December 2026 (I1): an empty value of any unit may have a meaning (D08, no end
  // date), so the texts are asked for it too; a given value that is not a code never.
  it('asks the texts for the words of a code or an empty value, never of another value', async () => {
    const gevraagd = [];
    const gegevens = await verzamelGegevens('lh-ontbreekt', sandboxMetLijfrente());
    const spoor = maakSpoor({
      gegevens,
      invoer: toInvoer(gegevens, {}),
      uitkomst: voorbeeldUitkomst(),
      regelversie: REGELVERSIE,
      berekendOp: BEREKEND_OP,
      teksten: {
        ...testTeksten,
        waarde: (gegeven, waarde, bronId) => {
          gevraagd.push([gegeven, waarde, bronId]);
          return gegeven === 'D08' ? 'leeg D08' : undefined;
        },
      },
    });
    for (const [gegeven, waarde, bronId] of gevraagd) {
      const { eenheid } = item(spoor, gegeven, bronId);
      expect(eenheid === 'CODE' || waarde === null, `${gegeven} ${bronId}`).toBe(true);
    }
    expect(gevraagd).toContainEqual(['D08', null, METABO]);
    expect(gevraagd).toContainEqual(['D14', null, METABO]);
    expect(item(spoor, 'D08', METABO)).toMatchObject({
      waarde: null,
      eenheid: 'DATUM',
      waardeTekst: 'leeg D08',
    });
    expect(item(spoor, 'D14', METABO)).not.toHaveProperty('waardeTekst');
  });

  it('asks the texts for the words of a coded value only', async () => {
    const spoor = await spoorVoor({ instantie: RECYCLE });
    expect(item(spoor, 'D06', METABO).waardeTekst).toBe(`waarde D06 PENSIOEN ${METABO}`);
    expect(item(spoor, 'D10', METABO).waardeTekst).toBe(`waarde D10 JA ${METABO}`);
    expect(item(spoor, 'scenarioBInstantie').waardeTekst).toBe(
      `waarde scenarioBInstantie ${RECYCLE}`
    );
    for (const i of spoor.invoer.filter((i) => i.eenheid !== 'CODE')) {
      expect(i, i.gegeven).not.toHaveProperty('waardeTekst');
    }
  });

  it('leaves out waardeTekst where the texts have none, and keeps the value exact', async () => {
    const spoor = await spoorVoor();
    // The hook has no words for a missing value: no instance chosen, here.
    expect(item(spoor, 'scenarioBInstantie')).not.toHaveProperty('waardeTekst');
    expect(item(spoor, 'scenarioBInstantie').waarde).toBeNull();
    expect(item(spoor, 'D06', METABO).waarde).toBe('PENSIOEN');
  });

  it('never carries a payer id', async () => {
    const spoor = await spoorVoor();
    expect(JSON.stringify(spoor)).not.toMatch(PAYER_IDS);
  });

  it('has one row per rule F01 to F12 with the exact outcome', async () => {
    const uitkomst = voorbeeldUitkomst();
    const { tussenresultaten } = await spoorVoor({ uitkomst });
    expect(tussenresultaten.map((r) => [r.regel, r.beslissing])).toEqual([
      ['F01', 'belastingplicht_en_scope'],
      ['F02', 'tariefgroep'],
      ['F03', 'kwalificatie_inkomstenbronnen'],
      ['F04', 'belastbaar_inkomen'],
      ['F05', 'belasting_box1'],
      ['F06', 'algemene_heffingskorting'],
      ['F07', 'ouderenkorting'],
      ['F08', 'alleenstaandeouderenkorting'],
      ['F09', 'voorheffingen'],
      ['F10', 'verwacht_saldo'],
      ['F11', 'meervoudige_loonheffingskorting'],
      ['F12', 'berekeningsstatus'],
    ]);
    const rij = (regel) => tussenresultaten.find((r) => r.regel === regel);
    expect(rij('F06')).toEqual({
      regel: 'F06',
      beslissing: 'algemene_heffingskorting',
      omschrijving: 'omschrijving F06',
      grondslag: 'grondslag F06',
      uitkomstTekst: 'uitkomst F06',
      uitkomst: { nominaal: 748.82 },
    });
    expect(rij('F09').uitkomst).toEqual(uitkomst.F09);
    expect(rij('F10').uitkomst).toEqual(uitkomst.scenarios);
    expect(rij('F12').uitkomst).toEqual(uitkomst.F12);
  });

  // Owner, 10 December 2026: under NIET_BEREKENBAAR no calculated amount anywhere. The rows of
  // the rules that produce amounts (F04 to F10) are left out; the inputs stay complete.
  it('under NIET_BEREKENBAAR leaves out the rows F04 to F10 and keeps every input', async () => {
    const uitkomst = fixtureUitkomst('lh-ontbreekt');
    const spoor = await spoorVoor({ scenario: 'lh-ontbreekt', uitkomst });
    const volledig = await spoorVoor({ scenario: 'lh-ontbreekt' });

    expect(spoor.tussenresultaten.map((r) => r.regel)).toEqual(['F01', 'F02', 'F03', 'F11', 'F12']);
    expect(spoor.status.code).toBe('NIET_BEREKENBAAR');
    expect(spoor.invoer).toEqual(volledig.invoer);
    expect(validate(spoor), JSON.stringify(validate.errors, null, 2)).toBe(true);
  });

  it('leaves out the same rows whatever the amount rules gave', async () => {
    const uitkomst = fixtureUitkomst('bram');
    uitkomst.F12 = { status: 'NIET_BEREKENBAAR', redenen: [], ontbrekend: [] };
    const { tussenresultaten } = await spoorVoor({ uitkomst });
    expect(tussenresultaten.map((r) => r.regel)).toEqual(['F01', 'F02', 'F03', 'F11', 'F12']);
  });

  it('gives the status with its reasons and missing items, each with its text', async () => {
    // Bram's result names no missing item; one about a payer is added to see its mapping.
    const uitkomst = voorbeeldUitkomst();
    uitkomst.F12.ontbrekend = [{ code: 'D14', bronId: METABO }];
    const { status } = await spoorVoor({ uitkomst });
    expect(status).toEqual({
      code: 'INDICATIEF',
      redenen: [
        { code: 'PARAMETERS_TE_BEVESTIGEN', tekst: 'reden PARAMETERS_TE_BEVESTIGEN' },
        { code: 'BURGEROPGAVE', tekst: 'reden BURGEROPGAVE' },
      ],
      ontbrekend: [{ code: 'D14', bronId: METABO, tekst: `reden D14 ${METABO}` }],
    });
  });

  it('accepts reasons the decision gives with a source', async () => {
    const uitkomst = voorbeeldUitkomst();
    uitkomst.F12.redenen = [{ code: 'LHK_ONBEKEND', bronId: RECYCLE }];
    const { status } = await spoorVoor({ uitkomst });
    expect(status.redenen).toEqual([
      { code: 'LHK_ONBEKEND', bronId: RECYCLE, tekst: `reden LHK_ONBEKEND ${RECYCLE}` },
    ]);
  });

  it('fails loudly when a source’s origin does not match its type’s', async () => {
    const gegevens = await verzamelGegevens('bram', sandboxMetLijfrente());
    gegevens.bronnen[0].herkomst = 'BURGER';
    expect(() =>
      maakSpoor({
        gegevens,
        invoer: toInvoer(gegevens, {}),
        uitkomst: voorbeeldUitkomst(),
        regelversie: REGELVERSIE,
        berekendOp: BEREKEND_OP,
        teksten: testTeksten,
      })
    ).toThrow(/b-3k9q/);
  });

  it('fails loudly when an input has no origin', async () => {
    const gegevens = await verzamelGegevens('bram', sandboxMetLijfrente());
    delete gegevens.herkomst['persoon.geboortedatum'];
    expect(() =>
      maakSpoor({
        gegevens,
        invoer: toInvoer(gegevens, {}),
        uitkomst: voorbeeldUitkomst(),
        regelversie: REGELVERSIE,
        berekendOp: BEREKEND_OP,
        teksten: testTeksten,
      })
    ).toThrow(/persoon\.geboortedatum/);
  });
});

describe('invoerUitSpoor (replay)', () => {
  // Every scenario, with a self-declared lijfrente, a citizen's LHK answer and a chosen
  // instance, so every kind of input and origin is in the trace.
  const replayGevallen = SCENARIO_NAMEN.flatMap((scenario) => [
    [scenario, undefined],
    [scenario, RECYCLE],
  ]);

  it.each(replayGevallen)(
    '%s (instance %s): the trace alone rebuilds the same variables and id',
    async (scenario, instantie) => {
      const sandbox = { ...sandboxMetLijfrente(), lhkAntwoorden: { [RECYCLE]: 'NEE' } };
      const gegevens = metInstantie(await verzamelGegevens(scenario, sandbox), { instantie });
      const invoer = toInvoer(gegevens);
      const spoor = maakSpoor({
        gegevens,
        invoer,
        uitkomst: voorbeeldUitkomst(),
        regelversie: REGELVERSIE,
        berekendOp: BEREKEND_OP,
        teksten: testTeksten,
      });

      // Through JSON, as a stored trace would be.
      const opgeslagen = JSON.parse(JSON.stringify(spoor));
      const herbouwd = invoerUitSpoor(opgeslagen.invoer);

      // Every input field of the decision is in the trace: nothing is lost on the way.
      expect(herbouwd).toEqual(invoer);
      const ontpak = (variabelen) =>
        Object.fromEntries(Object.entries(variabelen).map(([k, v]) => [k, JSON.parse(v.value)]));
      expect(ontpak(alsVariabelen(herbouwd))).toEqual(ontpak(toVariables(gegevens)));
      expect(berekeningId(herbouwd, opgeslagen.regelversie, opgeslagen.parameterset.id)).toBe(
        spoor.berekeningId
      );
    }
  );

  it('fails when the trace lacks an input', async () => {
    const spoor = await spoorVoor();
    const zonder = spoor.invoer.filter((i) => i.gegeven !== 'D03');
    expect(() => invoerUitSpoor(zonder)).toThrow(/D03/);
  });
});

describe('regelRijen (replay)', () => {
  it('gives the rule rows of the trace without their texts', async () => {
    const uitkomst = voorbeeldUitkomst();
    const spoor = await spoorVoor({ uitkomst });
    expect(regelRijen(uitkomst)).toEqual(
      spoor.tussenresultaten.map(({ regel, beslissing, uitkomst: u }) => ({
        regel,
        beslissing,
        uitkomst: u,
      }))
    );
  });

  it('leaves out F04 to F10 under NIET_BEREKENBAAR, as the trace does', () => {
    const rijen = regelRijen(fixtureUitkomst('lh-ontbreekt'));
    expect(rijen.map((r) => r.regel)).toEqual(['F01', 'F02', 'F03', 'F11', 'F12']);
  });
});

describe('berekeningId', () => {
  const invoer = () => ({
    persoon: { geboortedatum: '1958-05-12', fiscalePartner: true },
    bronnen: [{ bronId: 'b-3k9q', brutoGerealiseerd: 8300, verwachtLh: null }],
    context: { belastingjaar: 2026 },
  });

  it('is pa-2026- and 8 hex digits', () => {
    expect(berekeningId(invoer(), VERSIE_3, '2026.2')).toMatch(/^pa-2026-[0-9a-f]{8}$/);
  });

  it('is equal for equal inputs in a different key order', () => {
    const anders = {
      context: { belastingjaar: 2026 },
      bronnen: [{ verwachtLh: null, brutoGerealiseerd: 8300, bronId: 'b-3k9q' }],
      persoon: { fiscalePartner: true, geboortedatum: '1958-05-12' },
    };
    expect(berekeningId(anders, VERSIE_3, '2026.2')).toBe(
      berekeningId(invoer(), VERSIE_3, '2026.2')
    );
  });

  it('differs when one amount differs', () => {
    const anders = invoer();
    anders.bronnen[0].brutoGerealiseerd = 8300.01;
    expect(berekeningId(anders, VERSIE_3, '2026.2')).not.toBe(
      berekeningId(invoer(), VERSIE_3, '2026.2')
    );
  });

  it('differs between null and 0', () => {
    const nul = invoer();
    nul.bronnen[0].verwachtLh = 0;
    expect(berekeningId(nul, VERSIE_3, '2026.2')).not.toBe(
      berekeningId(invoer(), VERSIE_3, '2026.2')
    );
  });

  it('differs with the decision version and the parameter set', () => {
    const basis = berekeningId(invoer(), VERSIE_3, '2026.2');
    expect(berekeningId(invoer(), { nummer: '2026.2', versie: 4 }, '2026.2')).not.toBe(basis);
    expect(berekeningId(invoer(), VERSIE_3, '2026.1')).not.toBe(basis);
  });

  it('differs with the version number alone', () => {
    expect(berekeningId(invoer(), { nummer: '2026.1', versie: 3 }, '2026.2')).not.toBe(
      berekeningId(invoer(), VERSIE_3, '2026.2')
    );
  });

  it('ignores berekendOp', () => {
    const metTijd = { ...invoer(), berekendOp: '2026-12-10T10:30:00+01:00' };
    expect(berekeningId(metTijd, VERSIE_3, '2026.2')).toBe(
      berekeningId(invoer(), VERSIE_3, '2026.2')
    );
  });
});
