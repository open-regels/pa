import { describe, expect, it } from 'vitest';

import { SCENARIOS } from '../mock/scenarios.js';
import { verzamelGegevens } from './gegevens.js';

const leegSandbox = () => ({ lijfrentes: [], compleetBevestigd: false, lhkAntwoorden: {} });

const SVB = 'b-3k9q';
const METABO = 'b-7m2x';
const RECYCLE = 'b-p4tz';
const LIJFRENTE = 'b-9fwd';

const bram = () => verzamelGegevens('bram', leegSandbox());
const metId = (g, id) => g.bronnen.find((b) => b.bronId === id);

describe('verzamelGegevens', () => {
  it('bram: three sources from UWV, no lijfrente, peildatum 2026-08-31', async () => {
    const g = await bram();
    expect(
      g.bronnen.map((b) => [b.type, b.brutoGerealiseerd, b.brutoVerwacht, b.lhkStatus])
    ).toEqual([
      ['AOW', 8300, 3700, 'JA'],
      ['PENSIOEN', 13850, 6150, 'JA'],
      ['PENSIOEN', 12500, 5500, 'JA'],
    ]);
    expect(g.bronnen.map((b) => b.bronId)).toEqual([SVB, METABO, RECYCLE]);
    expect(g.bronnen.every((b) => b.peildatum === '2026-08-31')).toBe(true);
    expect(g.bronnen.every((b) => b.herkomst === 'BRON')).toBe(true);
    expect(g.bronnen.map((b) => [b.ingehoudenZvw, b.verwachtZvw])).toEqual([
      [402.55, 179.45],
      [671.73, 298.27],
      [606.25, 266.75],
    ]);
    expect(g.bronnen.map((b) => [b.ingehoudenLh, b.verwachtLh])).toEqual([
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
    expect(g.bronnen.map((b) => b.bijzondereUitkeringen)).toEqual([900, 1550, 1500]);
    expect(g.aanslag).toEqual({ box2: 0, box3: 0, aftrekposten: 0, voorlopigeAanslag: 0 });
    expect(g.persoon).toMatchObject({
      geboortedatum: '1958-05-12',
      aowIngangsdatum: '2025-05-12',
      fiscalePartner: true,
      aowNormAlleenstaande: false,
      fiscaleWoonplaats: 'NL',
    });
    expect(g.context).toMatchObject({
      belastingjaar: 2026,
      peildatum: '2026-08-31',
      compleetBevestigd: false,
      // No choice made: the DMN names the default (standaardInstantie), not the API.
      scenarioBInstantie: null,
    });
  });

  it('lh-ontbreekt: Metabo has no withheld loonheffing, null not 0', async () => {
    const g = await verzamelGegevens('lh-ontbreekt', leegSandbox());
    expect(metId(g, METABO).ingehoudenLh).toBeNull();
    expect(g.herkomst[`bronnen[${METABO}].ingehoudenLh`]).toMatchObject({
      waarde: null,
      herkomst: 'BRON',
    });
    expect(metId(g, SVB).ingehoudenLh).toBe(0);
    expect(g.bronnen).toHaveLength(3);
  });

  it('lhk-onbekend: Recycle Steel lhkStatus ONBEKEND', async () => {
    const g = await verzamelGegevens('lhk-onbekend', leegSandbox());
    expect(g.bronnen.map((b) => b.lhkStatus)).toEqual(['JA', 'JA', 'ONBEKEND']);
    expect(g.bronnen).toHaveLength(3);
  });

  it('lhk-een: 12000/23000/20000, LHK JA only at SVB, withholdings 0/4105.50/3570', async () => {
    const g = await verzamelGegevens('lhk-een', leegSandbox());
    const jaar = (b) => b.brutoGerealiseerd + b.brutoVerwacht;
    expect(g.bronnen.map(jaar)).toEqual([12000, 23000, 20000]);
    expect(g.bronnen.map((b) => b.lhkStatus)).toEqual(['JA', 'NEE', 'NEE']);
    expect(g.bronnen.map((b) => [b.brutoGerealiseerd, b.brutoVerwacht])).toEqual([
      [8300, 3700],
      [15850, 7150],
      [13833.33, 6166.67],
    ]);
    const lh = (b) => Math.round((b.ingehoudenLh + b.verwachtLh) * 100) / 100;
    expect(g.bronnen.map(lh)).toEqual([0, 4105.5, 3570]);
    expect(g.bronnen.every((b) => b.ingehoudenLh !== null && b.verwachtLh !== null)).toBe(true);
    expect(g.bronnen.map((b) => b.bijzondereUitkeringen)).toEqual([900, 1550, 1500]);
  });

  it('a lijfrente in the sandbox is added with herkomst BURGER and null verwachtLh/verwachtZvw', async () => {
    const sandbox = {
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
    };
    const g = await verzamelGegevens('bram', sandbox);
    expect(g.bronnen).toHaveLength(4);
    const l = metId(g, LIJFRENTE);
    expect(l).toMatchObject({
      type: 'LIJFRENTE',
      herkomst: 'BURGER',
      peildatum: '2026-08-31',
      lhkStatus: 'NEE',
      brutoGerealiseerd: 3350,
      brutoVerwacht: 1650,
      ingehoudenLh: 598,
      verwachtLh: null,
      verwachtZvw: null,
    });
    expect(g.context.compleetBevestigd).toBe(true);
    expect(g.herkomst[`bronnen[${LIJFRENTE}].ingehoudenLh`]).toMatchObject({
      waarde: 598,
      bron: 'Burgeropgave',
      herkomst: 'BURGER',
    });
    expect(g.herkomst[`bronnen[${SVB}].ingehoudenLh`].herkomst).toBe('BRON');
  });

  it('a citizen LHK answer replaces the source status and its herkomst becomes BURGER', async () => {
    const sandbox = { ...leegSandbox(), lhkAntwoorden: { [RECYCLE]: 'NEE' } };
    const g = await verzamelGegevens('lhk-onbekend', sandbox);
    expect(metId(g, RECYCLE).lhkStatus).toBe('NEE');
    expect(g.herkomst[`bronnen[${RECYCLE}].lhkStatus`]).toMatchObject({
      waarde: 'NEE',
      herkomst: 'BURGER',
    });
    expect(g.herkomst[`bronnen[${METABO}].lhkStatus`].herkomst).toBe('BRON');
    expect(metId(g, METABO).lhkStatus).toBe('JA');
  });

  it('records the origin of every value in a parallel herkomst map', async () => {
    const g = await bram();
    expect(g.herkomst['persoon.geboortedatum']).toEqual({
      waarde: '1958-05-12',
      bron: 'BRP',
      peildatum: '2026-08-31',
      herkomst: 'BRON',
    });
    expect(g.herkomst['persoon.aowNormAlleenstaande'].bron).toBe('SVB');
    expect(g.herkomst['persoon.fiscalePartner'].bron).toBe('Belastingdienst');
    expect(g.herkomst['aanslag.box2'].bron).toBe('Belastingdienst');
    expect(g.herkomst[`bronnen[${SVB}].ingehoudenLh`]).toEqual({
      waarde: 0,
      bron: 'UWV Polisadministratie',
      peildatum: '2026-08-31',
      herkomst: 'BRON',
    });
  });

  it('keeps payer ids inside the API: only the inhoudingsplichtigeId field carries them', async () => {
    const g = await bram();
    expect(g.bronnen.every((b) => typeof b.inhoudingsplichtigeId === 'string')).toBe(true);
    // Display names, not payer ids, are what resources may show.
    expect(g.bronnen.map((b) => b.uitvoerder)).toEqual(['SVB', 'Metabo BV', 'Recycle Steel BV']);
    const ids = new Set(g.bronnen.map((b) => b.inhoudingsplichtigeId));
    expect(ids.size).toBe(3);
    for (const sleutel of Object.keys(g.herkomst)) {
      expect(sleutel).not.toContain('inhoudingsplichtigeId');
    }
  });

  it('gives each citizen lijfrente its own non-null fictional payer id', async () => {
    const maak = (bronId) => ({ bronId, type: 'LIJFRENTE', brutoGerealiseerd: 1 });
    const sandbox = { ...leegSandbox(), lijfrentes: [maak(LIJFRENTE), maak('b-2abc')] };
    const g = await verzamelGegevens('bram', sandbox);
    const ids = g.bronnen.slice(3).map((b) => b.inhoudingsplichtigeId);
    expect(ids.every((id) => typeof id === 'string' && id.length > 0)).toBe(true);
    expect(new Set(ids).size).toBe(2);
    expect(ids.join()).not.toMatch(/\d{9}/);
  });

  it('has a herkomst entry for every leaf of the DMN input', async () => {
    const lijfrente = { bronId: LIJFRENTE, type: 'LIJFRENTE', ingehoudenLh: 598 };
    const sandbox = { ...leegSandbox(), lijfrentes: [lijfrente] };
    const g = await verzamelGegevens('bram', sandbox);
    const verwacht = [];
    for (const [veld, w] of Object.entries(g.persoon)) verwacht.push(['persoon.' + veld, w]);
    for (const [veld, w] of Object.entries(g.aanslag)) verwacht.push(['aanslag.' + veld, w]);
    for (const [veld, w] of Object.entries(g.context)) verwacht.push(['context.' + veld, w]);
    const uitgezonderd = [
      'bronId',
      'inhoudingsplichtigeId',
      'naam',
      'uitvoerder',
      'herkomst',
      'peildatum',
    ];
    for (const b of g.bronnen) {
      for (const [veld, w] of Object.entries(b)) {
        if (!uitgezonderd.includes(veld)) verwacht.push([`bronnen[${b.bronId}].${veld}`, w]);
      }
    }
    expect(verwacht.length).toBeGreaterThan(40);
    for (const [pad, waarde] of verwacht) {
      expect(g.herkomst[pad], pad).toBeDefined();
      expect(g.herkomst[pad].waarde, pad).toEqual(waarde);
    }
    expect(Object.keys(g.herkomst).filter((k) => k.includes('inhoudingsplichtigeId'))).toEqual([]);
    expect(g.herkomst['context.compleetBevestigd'].herkomst).toBe('BURGER');
    expect(g.herkomst[`bronnen[${LIJFRENTE}].type`].herkomst).toBe('BURGER');
  });

  it('no BSN anywhere: JSON of every scenario has no 9-digit number', async () => {
    for (const naam of Object.keys(SCENARIOS)) {
      const g = await verzamelGegevens(naam, leegSandbox());
      expect(JSON.stringify(g)).not.toMatch(/\d{9}/);
      expect(JSON.stringify(SCENARIOS[naam])).not.toMatch(/\d{9}/);
      expect(JSON.stringify(g)).not.toMatch(/bsn/i);
    }
  });

  it('returned objects are copies', async () => {
    const a = await bram();
    a.bronnen[0].brutoGerealiseerd = 1;
    a.persoon.geboortedatum = 'x';
    a.herkomst['persoon.geboortedatum'].waarde = 'x';
    const b = await bram();
    expect(b.bronnen[0].brutoGerealiseerd).toBe(8300);
    expect(b.persoon.geboortedatum).toBe('1958-05-12');
    expect(b.herkomst['persoon.geboortedatum'].waarde).toBe('1958-05-12');
  });

  it('does not change the sandbox it is given', async () => {
    const sandbox = {
      lijfrentes: [{ bronId: LIJFRENTE, type: 'LIJFRENTE', brutoGerealiseerd: 1 }],
      compleetBevestigd: false,
      lhkAntwoorden: {},
    };
    const voor = JSON.stringify(sandbox);
    const g = await verzamelGegevens('bram', sandbox);
    g.bronnen[3].brutoGerealiseerd = 9;
    expect(JSON.stringify(sandbox)).toBe(voor);
  });

  it('rejects an unknown scenario', async () => {
    await expect(verzamelGegevens('nergens', leegSandbox())).rejects.toThrow(/scenario/i);
  });
});
