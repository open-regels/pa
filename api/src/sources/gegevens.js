// Gathers the mock sources, the citizen's sandbox and the context into the DMN input shape
// (spec "The model": persoon, bronnen, aanslag, context), plus a parallel `herkomst` map for
// the trace: one entry per value, keyed by its path, with where it came from.
//
// Extra fields on a bron beyond the DMN's list: `naam` and `uitvoerder` (display names for
// the resources). `inhoudingsplichtigeId` is the fictional payer id (D09): it is for the DMN
// only. Resources must map bronnen to `bronId`/`naam`/`uitvoerder` and never pass it on.
import { BELASTINGJAAR, PEILDATUM, SCENARIO_NAMEN } from '../mock/scenarios.js';
import { BRON_NAAM as BRP, haalBrp } from './brp.js';
import { BRON_NAAM as BELASTINGDIENST, haalBelastingdienst } from './belastingdienst.js';
import { BRON_NAAM as POLIS, haalPolis } from './polis.js';
import { BRON_NAAM as SVB, haalSvb } from './svb.js';

const SYSTEEM = 'PA';
const BURGEROPGAVE = 'Burgeropgave';

const PERSOON_VELDEN = [
  'geboortedatum',
  'aowIngangsdatum',
  'fiscaleWoonplaats',
  'fiscalePartner',
  'aowNormAlleenstaande',
];
const BRON_VELDEN = [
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
];

function nullIfMissing(waarde) {
  return waarde === undefined ? null : waarde;
}

export async function verzamelGegevens(scenario, sandbox) {
  if (!SCENARIO_NAMEN.includes(scenario)) {
    throw new Error(`Unknown scenario: ${scenario}`);
  }
  const [brp, svb, polis, belastingdienst] = await Promise.all([
    haalBrp(scenario),
    haalSvb(scenario),
    haalPolis(scenario),
    haalBelastingdienst(scenario),
  ]);
  const herkomst = {};
  const noteer = (pad, waarde, bron, soort = 'BRON') => {
    herkomst[pad] = { waarde, bron, peildatum: PEILDATUM, herkomst: soort };
  };

  const persoonBron = {
    geboortedatum: [brp.geboortedatum, BRP],
    fiscalePartner: [belastingdienst.fiscalePartner, BELASTINGDIENST],
    aowIngangsdatum: [svb.aowIngangsdatum, SVB],
    aowNormAlleenstaande: [svb.aowNormAlleenstaande, SVB],
    fiscaleWoonplaats: [belastingdienst.fiscaleWoonplaats, BELASTINGDIENST],
  };
  const persoon = {};
  for (const veld of PERSOON_VELDEN) {
    const [waarde, bron] = persoonBron[veld];
    persoon[veld] = nullIfMissing(waarde);
    noteer(`persoon.${veld}`, persoon[veld], bron);
  }

  const aanslag = {};
  for (const [veld, waarde] of Object.entries(belastingdienst.aanslag)) {
    aanslag[veld] = nullIfMissing(waarde);
    noteer(`aanslag.${veld}`, aanslag[veld], BELASTINGDIENST);
  }

  const bronnen = polis.map((record) => {
    const bron = {
      bronId: record.bronId,
      inhoudingsplichtigeId: record.inhoudingsplichtigeId,
      type: record.type,
      naam: record.naam,
      uitvoerder: record.uitvoerder,
      herkomst: 'BRON',
      peildatum: PEILDATUM,
    };
    noteer(`bronnen[${record.bronId}].type`, bron.type, POLIS);
    for (const veld of BRON_VELDEN) {
      bron[veld] = nullIfMissing(record[veld]);
      noteer(`bronnen[${record.bronId}].${veld}`, bron[veld], POLIS);
    }
    return bron;
  });

  // The citizen's own lijfrentes: everything BURGER, the expected withholdings unknown (F09
  // estimates them).
  for (const lijfrente of structuredClone(sandbox.lijfrentes)) {
    const bron = {
      bronId: lijfrente.bronId,
      // Fictional, unique per source so F09 never merges two lijfrentes; internal only.
      inhoudingsplichtigeId: `BURGER-${lijfrente.bronId}`,
      type: lijfrente.type ?? 'LIJFRENTE',
      naam: nullIfMissing(lijfrente.naam),
      uitvoerder: nullIfMissing(lijfrente.uitvoerder),
      herkomst: 'BURGER',
      peildatum: PEILDATUM,
    };
    for (const veld of BRON_VELDEN) {
      bron[veld] = nullIfMissing(lijfrente[veld]);
    }
    bron.verwachtLh = null;
    bron.verwachtZvw = null;
    noteer(`bronnen[${bron.bronId}].type`, bron.type, BURGEROPGAVE, 'BURGER');
    for (const veld of BRON_VELDEN) {
      noteer(`bronnen[${bron.bronId}].${veld}`, bron[veld], BURGEROPGAVE, 'BURGER');
    }
    bronnen.push(bron);
  }

  // A citizen's answer about the loonheffingskorting replaces what the source delivered.
  for (const bron of bronnen) {
    const antwoord = sandbox.lhkAntwoorden[bron.bronId];
    if (antwoord !== undefined) {
      bron.lhkStatus = antwoord;
      noteer(`bronnen[${bron.bronId}].lhkStatus`, antwoord, BURGEROPGAVE, 'BURGER');
    }
  }

  const context = {
    belastingjaar: BELASTINGJAAR,
    peildatum: PEILDATUM,
    compleetBevestigd: sandbox.compleetBevestigd === true,
    // The citizen's choice for scenario B (operaton/invoer.js, metInstantie); without one,
    // null, and the DMN takes the default it names itself (standaardInstantie). The API does
    // not pick a payer.
    scenarioBInstantie: null,
  };
  for (const [veld, waarde] of Object.entries(context)) {
    if (veld === 'compleetBevestigd') noteer(`context.${veld}`, waarde, BURGEROPGAVE, 'BURGER');
    else noteer(`context.${veld}`, waarde, SYSTEEM);
  }

  return { persoon, bronnen, aanslag, context, herkomst };
}
