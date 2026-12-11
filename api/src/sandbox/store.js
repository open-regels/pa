// The sandbox: what a citizen changes while simulating, held in memory per session (one
// browser tab, X-PA-Sessie, or `gedeeld`) and scenario. Nothing here is sent anywhere; it is
// simulation only. The store holds only what the citizen typed, and logs nothing.
//
// The store neither parses nor validates: the resource (Task 11) turns the citizen's strings
// into numbers and dates and rejects bad input. The same goes for `zetLhk`: the store does not
// know a scenario's sources, so an unknown bronId is answered with a 404 by the resource.
//
// Cap, as in LVG's toestemmingen.js: a Map in insertion order; when there are more than `max`
// sessions the oldest goes. Like LVG, only insertion counts: reading or changing an existing
// session does not refresh it. One entry per session holds all its scenarios, so the cap
// counts sessions.
import { randomInt } from 'node:crypto';

import { SCENARIOS } from '../mock/scenarios.js';

export const MAX_BEWAARD = 1000;

// The contract's example lijfrente is not in a scenario but its id is in use.
const VASTE_IDS = ['b-9fwd'];

const BASE36 = '0123456789abcdefghijklmnopqrstuvwxyz';

// What a lijfrente carries into verzamelGegevens (sources/gegevens.js); absent becomes null.
const LIJFRENTE_VELDEN = [
  'naam',
  'uitvoerder',
  'type',
  'lhkStatus',
  'ingangsdatum',
  'einddatum',
  'brutoGerealiseerd',
  'brutoVerwacht',
  'bijzondereUitkeringen',
  'ingehoudenLh',
  'ingehoudenZvw',
];

const leeg = () => ({ lijfrentes: [], compleetBevestigd: false, lhkAntwoorden: {} });

function nieuwId() {
  let id = 'b-';
  for (let i = 0; i < 4; i++) id += BASE36[randomInt(BASE36.length)];
  return id;
}

export function createStore({ max = MAX_BEWAARD } = {}) {
  // session -> { [scenario]: Sandbox }
  const sessies = new Map();

  function begrens() {
    for (const sleutel of sessies.keys()) {
      if (sessies.size <= max) return;
      sessies.delete(sleutel);
    }
  }

  function schrijfbaar(sessie, scenario) {
    let entry = sessies.get(sessie);
    if (!entry) {
      entry = {};
      sessies.set(sessie, entry);
      begrens();
    }
    entry[scenario] ??= leeg();
    return entry[scenario];
  }

  function bezet(sandbox, scenario) {
    const ids = new Set(VASTE_IDS);
    for (const bron of SCENARIOS[scenario]?.polis ?? []) ids.add(bron.bronId);
    for (const lijfrente of sandbox.lijfrentes) ids.add(lijfrente.bronId);
    return ids;
  }

  return {
    lees(sessie, scenario) {
      return structuredClone(sessies.get(sessie)?.[scenario] ?? leeg());
    },

    voegLijfrenteToe(sessie, scenario, invoer) {
      const sandbox = schrijfbaar(sessie, scenario);
      const ids = bezet(sandbox, scenario);
      let bronId = nieuwId();
      while (ids.has(bronId)) bronId = nieuwId();
      const bron = { bronId, type: 'LIJFRENTE' };
      for (const veld of LIJFRENTE_VELDEN) {
        if (veld === 'type' && invoer[veld] === undefined) continue;
        bron[veld] = invoer[veld] ?? null;
      }
      sandbox.lijfrentes.push(bron);
      return structuredClone(bron);
    },

    bevestigCompleet(sessie, scenario) {
      schrijfbaar(sessie, scenario).compleetBevestigd = true;
    },

    zetLhk(sessie, scenario, bronId, status) {
      schrijfbaar(sessie, scenario).lhkAntwoorden[bronId] = status;
    },
  };
}
