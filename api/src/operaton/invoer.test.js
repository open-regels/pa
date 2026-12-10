import { describe, expect, it } from 'vitest';

import { verzamelGegevens } from '../sources/gegevens.js';
import { metInstantie, toInvoer, toVariables } from './invoer.js';

const leegSandbox = () => ({ lijfrentes: [], compleetBevestigd: false, lhkAntwoorden: {} });
const METABO = 'b-7m2x';
const RECYCLE = 'b-p4tz';

const gegevens = (scenario = 'bram') => verzamelGegevens(scenario, leegSandbox());
const ontpak = (variabele) => JSON.parse(variabele.value);

describe('payer aliases', () => {
  const SVB = 'b-3k9q';
  const REAL_ID = /LH-FICT|BURGER-b-/;
  const aliasVan = (invoer, bronId) =>
    invoer.bronnen.find((b) => b.bronId === bronId).inhoudingsplichtigeId;

  it('replaces each payer id with P1, P2, … in bronId order', async () => {
    const invoer = toInvoer(await gegevens(), {});
    // b-3k9q < b-7m2x < b-p4tz
    expect([SVB, METABO, RECYCLE].map((id) => aliasVan(invoer, id))).toEqual(['P1', 'P2', 'P3']);
  });

  it('gives the same aliases whatever the order of the sources', async () => {
    const g = await gegevens();
    const omgekeerd = { ...g, bronnen: [...g.bronnen].reverse() };
    const invoer = toInvoer(omgekeerd, {});
    expect([SVB, METABO, RECYCLE].map((id) => aliasVan(invoer, id))).toEqual(['P1', 'P2', 'P3']);
    expect(invoer.bronnen.map((b) => b.bronId)).toEqual([RECYCLE, METABO, SVB]);
  });

  it('gives sources of the same payer the same alias', async () => {
    const g = await gegevens();
    g.bronnen.find((b) => b.bronId === RECYCLE).inhoudingsplichtigeId = g.bronnen.find(
      (b) => b.bronId === SVB
    ).inhoudingsplichtigeId;
    const invoer = toInvoer(g, {});
    expect([SVB, METABO, RECYCLE].map((id) => aliasVan(invoer, id))).toEqual(['P1', 'P2', 'P1']);
  });

  it('keeps a missing payer id null', async () => {
    const g = await gegevens();
    g.bronnen.find((b) => b.bronId === METABO).inhoudingsplichtigeId = null;
    const invoer = toInvoer(g, {});
    expect([SVB, METABO, RECYCLE].map((id) => aliasVan(invoer, id))).toEqual(['P1', null, 'P2']);
  });

  it('sends no real payer id to the decision', async () => {
    const sandbox = {
      ...leegSandbox(),
      lijfrentes: [{ bronId: 'b-9fwd', type: 'LIJFRENTE', ingehoudenLh: 598 }],
    };
    const g = await verzamelGegevens('bram', sandbox);
    expect(JSON.stringify(toInvoer(g, {}))).not.toMatch(REAL_ID);
    expect(JSON.stringify(toVariables(g, {}))).not.toMatch(REAL_ID);
    expect(aliasVan(toInvoer(g, {}), 'b-9fwd')).toBe('P3');
  });
});

describe('toInvoer', () => {
  it('gives the four DMN inputs and nothing else', async () => {
    const invoer = toInvoer(await gegevens(), {});
    expect(Object.keys(invoer)).toEqual(['persoon', 'bronnen', 'aanslag', 'context']);
  });

  it('strips the display names from the sources, keeps the DMN fields', async () => {
    const { bronnen } = toInvoer(await gegevens(), {});
    for (const bron of bronnen) {
      expect(bron).not.toHaveProperty('naam');
      expect(bron).not.toHaveProperty('uitvoerder');
      expect(Object.keys(bron).sort()).toEqual(
        [
          'bronId',
          'inhoudingsplichtigeId',
          'type',
          'ingangsdatum',
          'einddatum',
          'lhkStatus',
          'brutoGerealiseerd',
          'brutoVerwacht',
          'bijzondereUitkeringen',
          'ingehoudenLh',
          'ingehoudenZvw',
          'verwachtLh',
          'verwachtZvw',
          'herkomst',
          'peildatum',
        ].sort()
      );
    }
  });

  it('keeps the gathered default instance, or takes the chosen one', async () => {
    const g = await gegevens();
    expect(toInvoer(g, {}).context.scenarioBInstantie).toBe(g.context.scenarioBInstantie);
    expect(toInvoer(g, { instantie: RECYCLE }).context.scenarioBInstantie).toBe(RECYCLE);
  });

  it('does not change the gathered data', async () => {
    const g = await gegevens();
    const voor = structuredClone(g);
    toInvoer(g, { instantie: RECYCLE });
    toVariables(g, { instantie: RECYCLE });
    metInstantie(g, { instantie: RECYCLE });
    expect(g).toEqual(voor);
  });
});

describe('toVariables', () => {
  it('sends each input as a Json variable', async () => {
    const variabelen = toVariables(await gegevens(), {});
    expect(Object.keys(variabelen)).toEqual(['persoon', 'bronnen', 'aanslag', 'context']);
    for (const variabele of Object.values(variabelen)) {
      expect(variabele.type).toBe('Json');
      expect(typeof variabele.value).toBe('string');
    }
    expect(ontpak(variabelen.bronnen)).toHaveLength(3);
    expect(ontpak(variabelen.context)).toEqual({
      belastingjaar: 2026,
      peildatum: '2026-08-31',
      compleetBevestigd: false,
      // No choice made: null, and the DMN takes its own default.
      scenarioBInstantie: null,
    });
  });

  it('passes a missing source value as null, never as 0', async () => {
    const variabelen = toVariables(await gegevens('lh-ontbreekt'), {});
    const metabo = ontpak(variabelen.bronnen).find((b) => b.bronId === METABO);
    expect(metabo).toHaveProperty('ingehoudenLh', null);
  });

  it('passes missing personal and assessment values as null', async () => {
    const g = await gegevens();
    g.persoon.aowNormAlleenstaande = null;
    g.aanslag.voorlopigeAanslag = null;
    const variabelen = toVariables(g, {});
    expect(ontpak(variabelen.persoon)).toHaveProperty('aowNormAlleenstaande', null);
    expect(ontpak(variabelen.aanslag)).toHaveProperty('voorlopigeAanslag', null);
  });

  it('carries the chosen instance', async () => {
    const variabelen = toVariables(await gegevens(), { instantie: RECYCLE });
    expect(ontpak(variabelen.context).scenarioBInstantie).toBe(RECYCLE);
  });
});

describe('metInstantie', () => {
  it('records a chosen instance as the citizen’s', async () => {
    const g = metInstantie(await gegevens(), { instantie: RECYCLE });
    expect(g.context.scenarioBInstantie).toBe(RECYCLE);
    expect(g.herkomst['context.scenarioBInstantie']).toEqual({
      waarde: RECYCLE,
      bron: 'Burgeropgave',
      peildatum: '2026-08-31',
      herkomst: 'BURGER',
    });
  });

  it('leaves the data as gathered without a choice', async () => {
    const g = await gegevens();
    expect(metInstantie(g, {})).toBe(g);
  });
});
