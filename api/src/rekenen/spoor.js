// The trace (`spoor`) of a calculation (spec, "The trace"; contract schema `Spoor`): the id,
// the time, the decision version, the parameter set the decision used, the exact inputs with
// their origin, one row per rule with its exact outcome, and the status.
//
// The structure is built here; every citizen-facing text comes from the injected `teksten`
// (api/src/mock/teksten.js, Tasks 11 and 12):
//
//   teksten.gegeven(gegeven)       → omschrijving of an input, by data item code ('D14')
//                                    or input name ('verwachtLh')
//   teksten.parameter(code)        → naam of a parameter value ('eersteSchijfGrens') that the
//                                    decision itself gives no name
//   teksten.regel(regel, uitkomst, status)
//                                  → { omschrijving, grondslag, uitkomstTekst } of a rule
//                                    row, from the rule's exact outcome (which may be null)
//                                    and the F12 status (under NIET_BEREKENBAAR the texts
//                                    name no amount)
//   teksten.reden({ code, bronId }) → text of a reason or a missing item of F12
//   teksten.waarde(gegeven, waarde, bronId)
//                                  → a coded input value in words (`waardeTekst`), or
//                                    undefined when there are none (contract 1.3.0)
//
// Each input also carries its unit (`eenheid`): what kind of value the input is, known from the
// input itself (the tables below), never guessed from its value, so a missing value has the same
// unit as a given one. Only a code (unit CODE) or an empty value (null) is put into words, and
// an empty value only where the texts give it a meaning (an end date that does not apply);
// otherwise it stays missing.
//
// `invoer` lists every decision input, a missing one as `waarde: null` (never 0), so the
// decision input can be rebuilt from the trace alone (`invoerUitSpoor`, for the replay).
// Under NIET_BEREKENBAAR the rows of F04 to F10 are left out (`regelRijen`); the inputs stay.
// Payer ids appear only as the per-calculation aliases of `toInvoer` (D09: `P1`, `P2`, …).
import { createHash } from 'node:crypto';

import { BESLISSING } from '../operaton/client.js';

// Where each input sits in the decision inputs, its data item code (D-code) or, for an input
// without one, its own name, and its unit (contract `Spoor.invoer[].eenheid`). In the order the
// trace lists them.
const PERSOON = [
  ['geboortedatum', 'D02', 'DATUM'],
  ['fiscaleWoonplaats', 'D03', 'LAND'],
  ['aowIngangsdatum', 'D04', 'DATUM'],
  ['fiscalePartner', 'D20', 'JA_NEE'],
  ['aowNormAlleenstaande', 'D21', 'JA_NEE'],
];
const AANSLAG = [
  ['box2', 'D17', 'EURO'],
  ['box3', 'D18', 'EURO'],
  ['aftrekposten', 'D19', 'EURO'],
  ['voorlopigeAanslag', 'D22', 'EURO'],
];
// A source's `bronId` is on each of its items; its `herkomst` and `peildatum` are those of
// its D06 item (checked when the trace is made).
const BRON = [
  ['type', 'D06', 'CODE'],
  ['ingangsdatum', 'D07', 'DATUM'],
  ['einddatum', 'D08', 'DATUM'],
  ['inhoudingsplichtigeId', 'D09', 'CODE'],
  ['lhkStatus', 'D10', 'CODE'],
  ['brutoGerealiseerd', 'D11', 'EURO'],
  ['brutoVerwacht', 'D12', 'EURO'],
  ['bijzondereUitkeringen', 'D13', 'EURO'],
  ['ingehoudenLh', 'D14', 'EURO'],
  ['ingehoudenZvw', 'D15', 'EURO'],
  ['verwachtLh', 'verwachtLh', 'EURO'],
  ['verwachtZvw', 'verwachtZvw', 'EURO'],
];
const CONTEXT = [
  ['belastingjaar', 'belastingjaar', 'JAAR'],
  ['peildatum', 'peildatum', 'DATUM'],
  ['compleetBevestigd', 'compleetBevestigd', 'JA_NEE'],
  ['scenarioBInstantie', 'scenarioBInstantie', 'CODE'],
];
const CODE = 'CODE';
const BRON_TYPE = 'D06';

// One row per rule, from the entry decision's result context (plan Task 17). F10 is the
// balance of the three scenarios. Decisions without an F-code (arbeidskorting,
// toepasbareKortingen, zvw) have no row: the contract allows rule codes F01 to F12 only.
export const REGELS = [
  ['F01', 'belastingplicht_en_scope', 'F01'],
  ['F02', 'tariefgroep', 'F02'],
  ['F03', 'kwalificatie_inkomstenbronnen', 'F03'],
  ['F04', 'belastbaar_inkomen', 'F04'],
  ['F05', 'belasting_box1', 'F05'],
  ['F06', 'algemene_heffingskorting', 'F06'],
  ['F07', 'ouderenkorting', 'F07'],
  ['F08', 'alleenstaandeouderenkorting', 'F08'],
  ['F09', 'voorheffingen', 'F09'],
  ['F10', 'verwacht_saldo', 'scenarios'],
  ['F11', 'meervoudige_loonheffingskorting', 'F11'],
  ['F12', 'berekeningsstatus', 'F12'],
];

// The rules that produce amounts. Under NIET_BEREKENBAAR the trace leaves out their rows, so it
// shows no calculated amount anywhere (owner, 10 December 2026); the inputs stay complete, so
// the replay still holds, and the same rows are left out every time.
const BEDRAGREGELS = new Set(['F04', 'F05', 'F06', 'F07', 'F08', 'F09', 'F10']);
const NIET_BEREKENBAAR = 'NIET_BEREKENBAAR';

/**
 * The rule rows of a result, without their texts: `{ regel, beslissing, uitkomst }` with the
 * decision's exact outcome (null included). The trace adds the texts; the replay compares these.
 */
export function regelRijen(uitkomst) {
  const getoond =
    uitkomst.F12?.status === NIET_BEREKENBAAR
      ? REGELS.filter(([regel]) => !BEDRAGREGELS.has(regel))
      : REGELS;
  return getoond.map(([regel, beslissing, sleutel]) => ({
    regel,
    beslissing,
    uitkomst: uitkomst[sleutel],
  }));
}

const ID_PREFIX = 'pa-2026-';

// JSON with the keys of every object sorted, so key order does not change the id.
const kanoniek = (waarde) => {
  if (Array.isArray(waarde)) return waarde.map(kanoniek);
  if (waarde === null || typeof waarde !== 'object') return waarde;
  return Object.fromEntries(
    Object.keys(waarde)
      .sort()
      .map((sleutel) => [sleutel, kanoniek(waarde[sleutel])])
  );
};

/**
 * `pa-2026-` and the first 8 hex digits of a SHA-256 over the canonical JSON of the decision
 * inputs, the version of the rules (its published number and the engine's) and the parameter set id. `berekendOp` is not part of it.
 */
export function berekeningId(invoer, { nummer, versie }, parametersetId) {
  const zonderTijd = { ...invoer };
  delete zonderTijd.berekendOp;
  const tekst = JSON.stringify(kanoniek({ invoer: zonderTijd, nummer, versie, parametersetId }));
  return ID_PREFIX + createHash('sha256').update(tekst).digest('hex').slice(0, 8);
}

const bronPad = (bronId, veld) => `bronnen[${bronId}].${veld}`;

function invoerItems(invoer, herkomst, teksten) {
  const oorsprongVan = (pad) => {
    const oorsprong = herkomst[pad];
    if (!oorsprong) throw new Error(`The trace has no origin for input ${pad}`);
    return oorsprong;
  };
  const items = [];
  const voegToe = ([, gegeven, eenheid], waarde, oorsprong, bronId) => {
    const item = { gegeven, omschrijving: teksten.gegeven(gegeven) };
    if (bronId !== undefined) item.bronId = bronId;
    item.waarde = waarde ?? null;
    item.eenheid = eenheid;
    if (eenheid === CODE || item.waarde === null) {
      const woorden = teksten.waarde(gegeven, item.waarde, bronId);
      if (woorden !== undefined) item.waardeTekst = woorden;
    }
    // What the citizen entered has no source name (contract example).
    if (oorsprong.herkomst === 'BRON' && oorsprong.bron) item.bron = oorsprong.bron;
    item.herkomst = oorsprong.herkomst;
    if (oorsprong.peildatum) item.peildatum = oorsprong.peildatum;
    items.push(item);
  };

  for (const rij of PERSOON) {
    const [veld] = rij;
    voegToe(rij, invoer.persoon[veld], oorsprongVan(`persoon.${veld}`));
  }
  for (const rij of AANSLAG) {
    const [veld] = rij;
    voegToe(rij, invoer.aanslag[veld], oorsprongVan(`aanslag.${veld}`));
  }
  for (const bron of invoer.bronnen) {
    const typeOorsprong = oorsprongVan(bronPad(bron.bronId, 'type'));
    // The source's own origin and peildatum travel on its D06 item; they must agree.
    if (typeOorsprong.herkomst !== bron.herkomst || typeOorsprong.peildatum !== bron.peildatum) {
      throw new Error(`The origin of source ${bron.bronId} does not match its type's origin`);
    }
    for (const rij of BRON) {
      const [veld] = rij;
      // The payer alias is made in toInvoer, from the same record as the source's type.
      const oorsprong =
        veld === 'inhoudingsplichtigeId' ? typeOorsprong : oorsprongVan(bronPad(bron.bronId, veld));
      voegToe(rij, bron[veld], oorsprong, bron.bronId);
    }
  }
  for (const rij of CONTEXT) {
    const [veld] = rij;
    voegToe(rij, invoer.context[veld], oorsprongVan(`context.${veld}`));
  }
  return items;
}

/**
 * The decision inputs rebuilt from a trace's `invoer` alone: what a replay sends to the
 * decision. `toInvoer(gegevens)` and `invoerUitSpoor(maakSpoor(...).invoer)` are equal.
 */
export function invoerUitSpoor(items) {
  const zoek = (gegeven, bronId) =>
    items.find((item) => item.gegeven === gegeven && item.bronId === bronId);
  const waardeVan = (gegeven, bronId) => {
    const item = zoek(gegeven, bronId);
    if (!item)
      throw new Error(`The trace has no input ${gegeven}${bronId ? ` for ${bronId}` : ''}`);
    return item.waarde;
  };
  const uit = (velden) =>
    Object.fromEntries(velden.map(([veld, gegeven]) => [veld, waardeVan(gegeven)]));

  const bronIds = [...new Set(items.filter((i) => i.bronId).map((i) => i.bronId))];
  const bronnen = bronIds.map((bronId) => {
    const type = zoek(BRON_TYPE, bronId);
    const bron = { bronId, herkomst: type.herkomst, peildatum: type.peildatum };
    for (const [veld, gegeven] of BRON) bron[veld] = waardeVan(gegeven, bronId);
    return bron;
  });
  return { persoon: uit(PERSOON), bronnen, aanslag: uit(AANSLAG), context: uit(CONTEXT) };
}

function parameterset(parameters, teksten) {
  return {
    id: parameters.id,
    bevestigd: parameters.bevestigd,
    waarden: parameters.waarden.map((w) => ({
      code: w.code,
      // A name of the decision's own goes first, so a new parameter needs no text here.
      naam: w.naam ?? teksten.parameter(w.code),
      waarde: w.waarde,
      eenheid: w.eenheid,
      bronnen: w.bronnen.map(({ code, titel, url }) =>
        url ? { code, titel, url } : { code, titel }
      ),
      status: w.status,
    })),
  };
}

// A reason or missing item of F12 may come as a code or as `{ code, bronId }`.
const metTekst = (teksten) => (reden) => {
  const { code, bronId } = typeof reden === 'string' ? { code: reden } : reden;
  const kaal = bronId ? { code, bronId } : { code };
  return { ...kaal, tekst: teksten.reden(kaal) };
};

/**
 * The trace of one calculation.
 *
 * @param {object} p
 * @param {object} p.gegevens   the gathered data, for the origin map `herkomst`
 * @param {object} p.invoer     the exact decision inputs (`toInvoer`)
 * @param {object} p.uitkomst   the entry decision's result context
 * @param {{ nummer: string, huidig: boolean, fictief: boolean, versie: number,
 *   definitieId: string }} p.regelversie the version of the rules that computed it
 * @param {string} p.berekendOp the time of the calculation, ISO date-time
 * @param {object} p.teksten    the texts, see the head of this file
 */
export function maakSpoor({ gegevens, invoer, uitkomst, regelversie, berekendOp, teksten }) {
  const reden = metTekst(teksten);
  return {
    berekeningId: berekeningId(invoer, regelversie, uitkomst.parameters.id),
    berekendOp,
    belastingjaar: invoer.context.belastingjaar,
    regelversie: {
      beslissing: BESLISSING,
      nummer: regelversie.nummer,
      huidig: regelversie.huidig,
      fictief: regelversie.fictief,
      versie: regelversie.versie,
      definitieId: regelversie.definitieId,
    },
    parameterset: parameterset(uitkomst.parameters, teksten),
    invoer: invoerItems(invoer, gegevens.herkomst, teksten),
    tussenresultaten: regelRijen(uitkomst).map(({ regel, beslissing, uitkomst: resultaat }) => {
      // The decision's outcome exactly, null included.
      const { omschrijving, grondslag, uitkomstTekst } = teksten.regel(
        regel,
        resultaat,
        uitkomst.F12.status
      );
      return { regel, beslissing, omschrijving, grondslag, uitkomstTekst, uitkomst: resultaat };
    }),
    status: {
      code: uitkomst.F12.status,
      redenen: uitkomst.F12.redenen.map(reden),
      ontbrekend: uitkomst.F12.ontbrekend.map(reden),
    },
  };
}
