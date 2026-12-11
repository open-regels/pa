import { describe, expect, it } from 'vitest';

import { SCENARIO_NAMEN } from '../mock/scenarios.js';
import { verzamelGegevens } from '../sources/gegevens.js';
import { createStore } from './store.js';

const SESSIE_A = '11111111-1111-4111-8111-111111111111';
const SESSIE_B = '22222222-2222-4222-8222-222222222222';

const invoer = (naam = 'Lijfrente — Nationale Nederlanden') => ({
  naam,
  uitvoerder: 'Nationale Nederlanden',
  lhkStatus: 'NEE',
  ingangsdatum: '2026-03-01',
  brutoGerealiseerd: 2000,
  brutoVerwacht: 1000,
});

describe('sandbox store', () => {
  it('starts empty', () => {
    const store = createStore();
    expect(store.lees(SESSIE_A, 'bram')).toEqual({
      lijfrentes: [],
      compleetBevestigd: false,
      lhkAntwoorden: {},
    });
  });

  it('keeps sessions separate', () => {
    const store = createStore();
    store.voegLijfrenteToe(SESSIE_A, 'bram', invoer());
    store.bevestigCompleet(SESSIE_A, 'bram');
    expect(store.lees(SESSIE_B, 'bram')).toEqual({
      lijfrentes: [],
      compleetBevestigd: false,
      lhkAntwoorden: {},
    });
    expect(store.lees(SESSIE_A, 'bram').lijfrentes).toHaveLength(1);
  });

  it('keeps scenarios within one session separate', () => {
    const store = createStore();
    store.voegLijfrenteToe(SESSIE_A, 'bram', invoer());
    store.zetLhk(SESSIE_A, 'bram', 'b-7m2x', 'NEE');
    store.bevestigCompleet(SESSIE_A, 'lhk-een');
    expect(store.lees(SESSIE_A, 'lhk-een')).toEqual({
      lijfrentes: [],
      compleetBevestigd: true,
      lhkAntwoorden: {},
    });
    expect(store.lees(SESSIE_A, 'bram').compleetBevestigd).toBe(false);
    expect(store.lees(SESSIE_A, 'bram').lhkAntwoorden).toEqual({ 'b-7m2x': 'NEE' });
  });

  it('treats gedeeld as a session like any other', () => {
    const store = createStore();
    store.voegLijfrenteToe('gedeeld', 'bram', invoer());
    expect(store.lees('gedeeld', 'bram').lijfrentes).toHaveLength(1);
    expect(store.lees(SESSIE_A, 'bram').lijfrentes).toHaveLength(0);
  });

  it('drops the oldest session when the cap is exceeded', () => {
    const store = createStore({ max: 1000 });
    for (let i = 0; i < 1000; i++) store.bevestigCompleet(`s-${i}`, 'bram');
    expect(store.lees('s-0', 'bram').compleetBevestigd).toBe(true);
    store.bevestigCompleet('s-1000', 'bram');
    expect(store.lees('s-0', 'bram').compleetBevestigd).toBe(false);
    expect(store.lees('s-1', 'bram').compleetBevestigd).toBe(true);
    expect(store.lees('s-1000', 'bram').compleetBevestigd).toBe(true);
  });

  it('counts sessions, not scenarios, and does not refresh on read', () => {
    const store = createStore({ max: 2 });
    store.bevestigCompleet('a', 'bram');
    store.bevestigCompleet('a', 'lhk-een');
    store.bevestigCompleet('b', 'bram');
    store.lees('a', 'bram');
    store.bevestigCompleet('a', 'lh-ontbreekt');
    expect(store.lees('a', 'bram').compleetBevestigd).toBe(true);
    store.bevestigCompleet('c', 'bram');
    expect(store.lees('a', 'bram').compleetBevestigd).toBe(false);
    expect(store.lees('b', 'bram').compleetBevestigd).toBe(true);
  });

  it('reading an unknown session does not create an entry', () => {
    const store = createStore({ max: 1 });
    store.bevestigCompleet('a', 'bram');
    store.lees('b', 'bram');
    expect(store.lees('a', 'bram').compleetBevestigd).toBe(true);
  });

  it('returns copies', () => {
    const store = createStore();
    const bron = store.voegLijfrenteToe(SESSIE_A, 'bram', invoer());
    bron.naam = 'veranderd';
    const gelezen = store.lees(SESSIE_A, 'bram');
    gelezen.lijfrentes[0].naam = 'veranderd';
    gelezen.lijfrentes.push({});
    gelezen.lhkAntwoorden.x = 'JA';
    gelezen.compleetBevestigd = true;
    const opnieuw = store.lees(SESSIE_A, 'bram');
    expect(opnieuw.lijfrentes).toHaveLength(1);
    expect(opnieuw.lijfrentes[0].naam).toBe('Lijfrente — Nationale Nederlanden');
    expect(opnieuw.lhkAntwoorden).toEqual({});
    expect(opnieuw.compleetBevestigd).toBe(false);
  });

  it('does not keep the caller invoer by reference', () => {
    const store = createStore();
    const gegeven = invoer();
    store.voegLijfrenteToe(SESSIE_A, 'bram', gegeven);
    gegeven.naam = 'veranderd';
    expect(store.lees(SESSIE_A, 'bram').lijfrentes[0].naam).toBe(
      'Lijfrente — Nationale Nederlanden'
    );
  });

  it('records lhk answers per bron id', () => {
    const store = createStore();
    store.zetLhk(SESSIE_A, 'bram', 'b-7m2x', 'JA');
    store.zetLhk(SESSIE_A, 'bram', 'b-p4tz', 'ONBEKEND');
    store.zetLhk(SESSIE_A, 'bram', 'b-7m2x', 'NEE');
    expect(store.lees(SESSIE_A, 'bram').lhkAntwoorden).toEqual({
      'b-7m2x': 'NEE',
      'b-p4tz': 'ONBEKEND',
    });
  });

  it('gives added sources a b- plus 4 base36 id that is unique', () => {
    const store = createStore();
    const ids = new Set();
    for (let i = 0; i < 200; i++) {
      const bron = store.voegLijfrenteToe(SESSIE_A, 'bram', invoer());
      expect(bron.bronId).toMatch(/^b-[0-9a-z]{4}$/);
      ids.add(bron.bronId);
    }
    expect(ids.size).toBe(200);
    for (const vast of ['b-3k9q', 'b-7m2x', 'b-p4tz', 'b-9fwd']) expect(ids.has(vast)).toBe(false);
  });

  it('produces a source shape that verzamelGegevens reads as BURGER', async () => {
    const store = createStore();
    const bron = store.voegLijfrenteToe(SESSIE_A, 'bram', invoer());
    const g = await verzamelGegevens('bram', store.lees(SESSIE_A, 'bram'));
    const gevonden = g.bronnen.find((b) => b.bronId === bron.bronId);
    expect(gevonden).toMatchObject({
      herkomst: 'BURGER',
      type: 'LIJFRENTE',
      naam: 'Lijfrente — Nationale Nederlanden',
      uitvoerder: 'Nationale Nederlanden',
      lhkStatus: 'NEE',
      ingangsdatum: '2026-03-01',
      brutoGerealiseerd: 2000,
      brutoVerwacht: 1000,
      ingehoudenLh: null,
      ingehoudenZvw: null,
    });
    expect(g.herkomst[`bronnen[${bron.bronId}].brutoGerealiseerd`].herkomst).toBe('BURGER');
  });

  it('knows all four scenario names', () => {
    const store = createStore();
    for (const naam of SCENARIO_NAMEN) expect(store.lees(SESSIE_A, naam).lijfrentes).toEqual([]);
  });
});
