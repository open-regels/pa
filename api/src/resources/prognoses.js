// Screens 4 to 8: the forecast for a tax year (GET /prognoses/{belastingjaar}).
//
// The decision `pa_prognose_2026` is evaluated once; this resource only maps its result
// (`Uitkomst`, plan Task 17 with the Task 12 additions) to the contract's `Prognose` and adds
// the texts from mock/teksten.js. Every amount, total, status, signal, default and action is
// the decision's: nothing is computed, summed or rounded here (CLAUDE.md, "The DMN decides").
//
// The forecast cannot fall back: when the engine cannot be reached, or its result lacks a
// part this page needs or names a code there is no text for, the answer is 503 `De berekening
// is nu niet beschikbaar`. A missing amount is never shown as 0. Under NIET_BEREKENBAAR no
// calculated amount is given: no `prognose`, no totals, and texts without amounts.
import { errorName, json, ProblemError } from '../core/http.js';
import {
  ACTIES,
  REGELS,
  GEGEVENS,
  INVOERWAARDEN,
  NIET_BEREKEND,
  ONTBREKEND,
  PARAMETERS,
  PROBLEMEN,
  PROGNOSE,
  REDENEN,
  REGELTEKSTEN,
} from '../mock/teksten.js';
import { BELASTINGJAAR } from '../mock/scenarios.js';
import { OperatonError } from '../operaton/client.js';
import { NUMMER } from '../regels/publicatie.js';
import { berekenPrognose } from '../rekenen/prognose.js';
import { verzamelGegevens } from '../sources/gegevens.js';
import { nietGevonden, onleesbaar, ruimteVan } from './gedeeld.js';

const NIET_BEREKENBAAR = 'NIET_BEREKENBAAR';
const SOORTEN_SALDO = ['BIJBETALEN', 'TERUGKRIJGEN', 'NIHIL'];
// The contract's `BronId` parameter, and its integer `belastingjaar` (no leading zeros).
const BRON_ID = /^b-[0-9a-z]{4}$/;
const JAAR = /^(0|[1-9][0-9]{0,8})$/;

const probleem = (status, { title, burgerActie }) =>
  new ProblemError(status, title, undefined, burgerActie);

/** The decision's result lacks or misstates a part this page needs. Its name only. */
const onbruikbaar = (deel) => new OperatonError(`The decision gave no usable ${deel}`);

const isObject = (waarde) =>
  typeof waarde === 'object' && waarde !== null && !Array.isArray(waarde);

/** An amount of the decision, as it is; a missing one is never taken as 0. */
function bedrag(waarde, deel) {
  if (typeof waarde !== 'number' || !Number.isFinite(waarde)) throw onbruikbaar(deel);
  return waarde;
}

// A deduction is shown as a negative row (contract `OpbouwRegel`): presentation of the
// decision's amount, not a calculation (plan, Task 12 deviation). 0 stays 0, not -0.
const alsAftrek = (waarde) => (waarde === 0 ? 0 : -waarde);

/** The gathered source the decision names; an id it does not know is unusable output. */
function bronVan(bronnen, bronId, deel) {
  const bron = bronnen.find((b) => b.bronId === bronId);
  if (!bron) throw onbruikbaar(deel);
  return bron;
}

const uitvoerdersVan = (bronnen, bronIds, deel) => {
  if (!Array.isArray(bronIds) || bronIds.length === 0) throw onbruikbaar(deel);
  return [...new Set(bronIds.map((bronId) => bronVan(bronnen, bronId, deel).uitvoerder))];
};

// ---- Request --------------------------------------------------------------------------

function leesJaar(tekst) {
  if (typeof tekst !== 'string' || !JAAR.test(tekst)) throw onleesbaar();
  if (Number(tekst) !== BELASTINGJAAR) throw probleem(404, PROBLEMEN.geenPrognose);
  return BELASTINGJAAR;
}

function leesInstantie(query) {
  const instantie = query?.instantie;
  if (instantie === undefined) return undefined;
  if (typeof instantie !== 'string' || !BRON_ID.test(instantie)) throw onleesbaar();
  return instantie;
}

function leesRegelversie(query) {
  const regelversie = query?.regelversie;
  if (regelversie === undefined) return undefined;
  if (typeof regelversie !== 'string' || !NUMMER.test(regelversie)) throw onleesbaar();
  return regelversie;
}

// ---- The trace's texts ----------------------------------------------------------------

/** The text of a reason or missing item of F12; a reason about one payer names it. */
function redenTekst(code, bronId, bronnen) {
  const tabel = Object.hasOwn(REDENEN, code) ? REDENEN : ONTBREKEND;
  if (typeof code !== 'string' || !Object.hasOwn(tabel, code)) throw onbruikbaar('F12 code');
  const tekst = tabel[code];
  if (tekst.length === 0) return tekst();
  if (bronId === undefined) throw onbruikbaar('F12 bronId');
  return tekst(bronVan(bronnen, bronId, 'F12 bronId').uitvoerder);
}

/**
 * The texts of the trace (rekenen/spoor.js) for this calculation's sources. Exported for the
 * stored traces of the DMN replay test (api/test/dmn/replay.test.js).
 */
export function spoorTeksten(bronnen) {
  return {
    gegeven(gegeven) {
      // The inputs are the API's own: a missing text is a fault here, not in the engine.
      if (!Object.hasOwn(GEGEVENS, gegeven)) throw new Error(`No text for input ${gegeven}`);
      return GEGEVENS[gegeven];
    },
    parameter(code) {
      if (typeof code !== 'string' || !Object.hasOwn(PARAMETERS, code)) {
        throw onbruikbaar('parameter code');
      }
      return PARAMETERS[code];
    },
    regel(regel, uitkomst, status) {
      const { omschrijving, grondslag, uitkomst: tekst } = REGELTEKSTEN[regel];
      if (uitkomst === null) return { omschrijving, grondslag, uitkomstTekst: NIET_BEREKEND };
      try {
        return {
          omschrijving,
          grondslag,
          uitkomstTekst: tekst(uitkomst, status !== NIET_BEREKENBAAR),
        };
      } catch (error) {
        // A text could not be made from the outcome: a part missing, a value not a number,
        // or a code without a text.
        if (error instanceof TypeError) throw onbruikbaar(`${regel} outcome`);
        throw error;
      }
    },
    reden: ({ code, bronId }) => redenTekst(code, bronId, bronnen),
    waarde(gegeven, waarde, bronId) {
      if (!Object.hasOwn(INVOERWAARDEN, gegeven)) return undefined;
      const bronVan = (id) => bronnen.find((bron) => bron.bronId === id);
      return INVOERWAARDEN[gegeven](waarde, { bronId, bronVan }) ?? undefined;
    },
  };
}

// ---- The forecast ---------------------------------------------------------------------

function inkomenVan(F04, bronnen, peildatum, berekenbaar) {
  if (!isObject(F04) || !Array.isArray(F04.bronnen)) throw onbruikbaar('F04');
  // Per source the decision's heelJaar, after F09's deduplication: a source it dropped is
  // not listed. Under NIET_BEREKENBAAR a yearly amount the decision could not make (null) is
  // left out of the row, and so is a gross amount the source did not deliver (review M2);
  // otherwise a missing amount is unusable output, never shown as 0.
  const heelJaar = new Map();
  for (const item of F04.bronnen) {
    if (!isObject(item)) throw onbruikbaar('F04.bronnen');
    bronVan(bronnen, item.bronId, 'F04.bronnen');
    heelJaar.set(
      item.bronId,
      !berekenbaar && item.heelJaar === null ? null : bedrag(item.heelJaar, 'F04.bronnen.heelJaar')
    );
  }
  const perBron = bronnen
    .filter((bron) => heelJaar.has(bron.bronId))
    .map((bron) => {
      // What the source delivered: when the forecast is computed, a source without its gross
      // amounts is a fault here.
      if (berekenbaar && (bron.brutoGerealiseerd === null || bron.brutoVerwacht === null)) {
        throw new Error(`Source ${bron.bronId} lacks its gross amounts`);
      }
      const rij = { bronId: bron.bronId, naam: bron.naam };
      if (bron.brutoGerealiseerd !== null) rij.alOntvangen = bron.brutoGerealiseerd;
      if (bron.brutoVerwacht !== null) rij.nogVerwacht = bron.brutoVerwacht;
      if (heelJaar.get(bron.bronId) !== null) rij.heelJaar = heelJaar.get(bron.bronId);
      return rij;
    });

  const inkomen = { peildatum };
  if (berekenbaar) {
    inkomen.totaalBruto = bedrag(F04.totaalBruto, 'F04.totaalBruto');
    inkomen.alOntvangen = bedrag(F04.alOntvangen, 'F04.alOntvangen');
    inkomen.nogVerwacht = bedrag(F04.nogVerwacht, 'F04.nogVerwacht');
    inkomen.verzamelinkomen = bedrag(F04.verzamelinkomen, 'F04.verzamelinkomen');
  }
  inkomen.perBron = perBron;
  return inkomen;
}

// The contract's `Saldo`: the decision's kind and amount (`saldoBedrag`, never negative). The
// signed `saldo` is the breakdown's last row (owner, 10 December 2026).
function saldoVan(scenario, deel) {
  if (!SOORTEN_SALDO.includes(scenario?.soort)) throw onbruikbaar(`${deel}.soort`);
  return { soort: scenario.soort, bedrag: bedrag(scenario.saldoBedrag, `${deel}.saldoBedrag`) };
}

const scenarioVan = (uitkomst, code) => {
  const scenario = uitkomst.scenarios?.[code];
  if (!isObject(scenario)) throw onbruikbaar(`scenarios.${code}`);
  return scenario;
};

// F11 as the forecast shows it: the count, and the payers whose status is not known (spec,
// lhk-onbekend), with screen 3's text for them.
function signaalVan(F11, bronnen) {
  if (!F11.signaal) return { meervoudigeLoonheffingskorting: false };
  const signaal = { meervoudigeLoonheffingskorting: true, tekst: PROGNOSE.signaal(F11.aantalJa) };
  if (F11.onbekend.length > 0) {
    signaal.aanvulling = REGELS.F11.aanvulling(
      uitvoerdersVan(bronnen, F11.onbekend, 'F11.onbekend')
    );
  }
  return signaal;
}

/** Screen 5: the balance of scenario A and its breakdown, the last row the balance. */
function prognoseVan(uitkomst, bronnen) {
  const A = scenarioVan(uitkomst, 'A');
  const saldo = saldoVan(A, 'scenarios.A');
  const rij = (code, waarde) => ({ code, label: PROGNOSE.opbouw[code], bedrag: waarde });
  return {
    saldo,
    jaarheffing: bedrag(A.jaarheffing, 'scenarios.A.jaarheffing'),
    opbouw: [
      rij('BELASTING_EN_PREMIES', bedrag(uitkomst.F05?.belastingEnPremies, 'F05')),
      rij('HEFFINGSKORTINGEN', alsAftrek(bedrag(A.kortingen, 'scenarios.A.kortingen'))),
      rij('BIJDRAGE_ZVW', bedrag(A.zvwVerschuldigd, 'scenarios.A.zvwVerschuldigd')),
      rij('INGEHOUDEN', alsAftrek(bedrag(A.ingehouden, 'scenarios.A.ingehouden'))),
      // A provisional assessment not known to be paid (D22 missing) stays null: the decision
      // left it out of the balance and names D22 (owner, D22). Never shown as 0.
      rij(
        'VOORLOPIGE_AANSLAG',
        A.voorlopigeAanslag === null
          ? null
          : alsAftrek(bedrag(A.voorlopigeAanslag, 'scenarios.A.voorlopigeAanslag'))
      ),
      // Signed, so the rows always add up (a refund is negative).
      rij('SALDO', bedrag(A.saldo, 'scenarios.A.saldo')),
    ],
    signaal: signaalVan(uitkomst.F11, bronnen),
  };
}

function parameterWaarde(parameters, code) {
  const waarde = Array.isArray(parameters?.waarden)
    ? parameters.waarden.find((w) => w?.code === code)
    : undefined;
  return bedrag(waarde?.waarde, `parameter ${code}`);
}

/** Screen 6: the four steps, with the decision's amounts or, under NIET_BEREKENBAAR, without. */
function uitlegVan(uitkomst, berekenbaar) {
  const tarief1 = parameterWaarde(uitkomst.parameters, 'tariefSchijf1Aow');
  const tarief2 = parameterWaarde(uitkomst.parameters, 'tariefSchijf2');
  if (!berekenbaar) {
    const tekst = PROGNOSE.uitlegZonderBedragen;
    return [
      { code: 'SAMENVOEGEN', tekst: tekst.SAMENVOEGEN() },
      { code: 'TARIEVEN', tekst: tekst.TARIEVEN(tarief1, tarief2) },
      { code: 'HEFFINGSKORTINGEN', tekst: tekst.HEFFINGSKORTINGEN() },
      { code: 'VOORHEFFINGEN', tekst: tekst.VOORHEFFINGEN() },
    ];
  }
  const tekst = PROGNOSE.uitleg;
  const A = scenarioVan(uitkomst, 'A');
  return [
    {
      code: 'SAMENVOEGEN',
      tekst: tekst.SAMENVOEGEN(bedrag(uitkomst.F04.totaalBruto, 'F04.totaalBruto')),
    },
    {
      code: 'TARIEVEN',
      tekst: tekst.TARIEVEN(
        bedrag(uitkomst.F02?.eersteSchijfGrens, 'F02.eersteSchijfGrens'),
        tarief1,
        tarief2
      ),
    },
    {
      code: 'HEFFINGSKORTINGEN',
      tekst: tekst.HEFFINGSKORTINGEN(
        bedrag(uitkomst.F06?.nominaal, 'F06.nominaal'),
        bedrag(uitkomst.F07?.nominaal, 'F07.nominaal')
      ),
    },
    {
      code: 'VOORHEFFINGEN',
      tekst: tekst.VOORHEFFINGEN(bedrag(A.ingehouden, 'scenarios.A.ingehouden')),
    },
  ];
}

// Scenario B: the payers whose effect the decision did not count, with their text. A missing
// list is unusable, never read as "none".
function nietMeegerekendVan(B, bronnen) {
  const lijst = B.nietMeegerekend;
  if (!Array.isArray(lijst)) throw onbruikbaar('scenarios.B.nietMeegerekend');
  return lijst.map((bronId) => ({
    code: 'LHK_ONBEKEND',
    bronId,
    tekst: PROGNOSE.nietMeegerekend.LHK_ONBEKEND(
      bronVan(bronnen, bronId, 'scenarios.B.nietMeegerekend').uitvoerder
    ),
  }));
}

/** Screen 7: A, B and C. Under NIET_BEREKENBAAR without amounts. */
function scenariosVan(uitkomst, bronnen, berekenbaar) {
  const teksten = PROGNOSE.scenarios;
  const A = { code: 'A', soort: 'REFERENTIE', titel: teksten.A.titel };
  if (uitkomst.F11.signaal) A.tekst = teksten.A.tekst;

  const B = { code: 'B', soort: 'SIMULATIE', titel: teksten.B.titel };
  const C = { code: 'C', soort: 'SIMULATIE', titel: teksten.C.titel };
  const decisionB = uitkomst.scenarios?.B;

  if (!berekenbaar) {
    // Only what names no amount: the instantie the decision used, the payers not counted.
    if (isObject(decisionB)) {
      if (decisionB.instantie !== undefined && decisionB.instantie !== null) {
        B.instantie = bronVan(bronnen, decisionB.instantie, 'scenarios.B.instantie').bronId;
      }
      const nietMeegerekend = nietMeegerekendVan(decisionB, bronnen);
      if (nietMeegerekend.length > 0) B.nietMeegerekend = nietMeegerekend;
    }
    return [A, B, C];
  }

  A.saldo = saldoVan(scenarioVan(uitkomst, 'A'), 'scenarios.A');

  const sB = scenarioVan(uitkomst, 'B');
  B.instantie = bronVan(bronnen, sB.instantie, 'scenarios.B.instantie').bronId;
  // The change per month: signed for the breakdown, and the decision's kind and amount (never
  // negative) with the text for that kind (owner, Part 4 final review I1).
  B.extraInhoudingPerMaand = bedrag(sB.extraInhoudingPerMaand, 'scenarios.B.extraInhouding');
  const extraTekst = teksten.B.extraInhouding;
  if (
    typeof sB.extraInhoudingSoort !== 'string' ||
    !Object.hasOwn(extraTekst, sB.extraInhoudingSoort)
  ) {
    throw onbruikbaar('scenarios.B.extraInhoudingSoort');
  }
  B.extraInhoudingSoort = sB.extraInhoudingSoort;
  B.extraInhoudingBedrag = bedrag(sB.extraInhoudingBedrag, 'scenarios.B.extraInhoudingBedrag');
  B.tekst = extraTekst[B.extraInhoudingSoort](B.extraInhoudingBedrag);
  B.saldo = saldoVan(sB, 'scenarios.B');
  const nietMeegerekend = nietMeegerekendVan(sB, bronnen);
  if (nietMeegerekend.length > 0) B.nietMeegerekend = nietMeegerekend;

  // C's amounts are left out when nothing is due (the decision gives none then).
  const sC = scenarioVan(uitkomst, 'C');
  for (const veld of ['voorlopigeAanslag', 'termijnen', 'termijnbedrag', 'laatsteTermijn']) {
    if (sC[veld] === null || sC[veld] === undefined) continue;
    C[veld] = bedrag(sC[veld], `scenarios.C.${veld}`);
  }
  if (C.termijnen !== undefined && !(Number.isInteger(C.termijnen) && C.termijnen >= 1)) {
    throw onbruikbaar('scenarios.C.termijnen');
  }
  if (sC.saldo !== null && sC.saldo !== undefined) C.saldo = saldoVan(sC, 'scenarios.C');
  return [A, B, C];
}

/**
 * Every source can be chosen for scenario B; the default is the decision's. Under
 * NIET_BEREKENBAAR the decision may name none (no income source: it names D05), so none is
 * marked; in a forecast a default is required (review M5).
 */
function keuzeInstantiesVan(standaardInstantie, bronnen, berekenbaar) {
  if (berekenbaar || standaardInstantie !== null) {
    bronVan(bronnen, standaardInstantie, 'standaardInstantie');
  }
  return bronnen.map((bron) => ({
    bronId: bron.bronId,
    naam: bron.uitvoerder,
    standaard: bron.bronId === standaardInstantie,
  }));
}

/**
 * What `vraag-ontbrekende-gegevens-op` names, from the decision's missing items: the payers of
 * the items with a `bronId`, whether those are all withheld loonheffing (D14), and whether an
 * item is about the person (no `bronId`). An item without a `bronId` is never a payer (review
 * I1). Only which text to show is chosen here; the items are the decision's.
 */
function ontbrekendVoorActie(ontbrekend, bronnen) {
  if (!Array.isArray(ontbrekend) || ontbrekend.length === 0) throw onbruikbaar('F12.ontbrekend');
  const overBron = ontbrekend.filter((item) => item?.bronId !== undefined && item?.bronId !== null);
  return {
    uitvoerders:
      overBron.length === 0
        ? []
        : uitvoerdersVan(
            bronnen,
            overBron.map((item) => item.bronId),
            'F12.ontbrekend'
          ),
    alleenLoonheffing: overBron.every((item) => item.code === 'D14'),
    overPersoon: overBron.length < ontbrekend.length,
  };
}

/** The decision's actions, in its order, with their texts and links. */
function actiesVan(uitkomst, bronnen) {
  if (!Array.isArray(uitkomst.acties)) throw onbruikbaar('acties');
  return uitkomst.acties.map((code) => {
    if (typeof code !== 'string' || !Object.hasOwn(ACTIES, code)) throw onbruikbaar('acties');
    if (code === 'controleer-loonheffingskorting') {
      return ACTIES[code](uitvoerdersVan(bronnen, uitkomst.F11.ja, 'F11.ja'));
    }
    if (code === 'vraag-ontbrekende-gegevens-op') {
      return ACTIES[code](ontbrekendVoorActie(uitkomst.F12.ontbrekend, bronnen));
    }
    return ACTIES[code]();
  });
}

function naarPrognose(uitkomst, spoor, gegevens) {
  const { bronnen, context } = gegevens;
  // F11 is read on every screen of the forecast: its signal, A's text and the actions.
  if (!isObject(uitkomst.F11)) throw onbruikbaar('F11');
  // The status and its texts are the trace's own (spoor.js maps F12 once).
  const berekenbaar = spoor.status.code !== NIET_BEREKENBAAR;

  const prognose = {
    belastingjaar: context.belastingjaar,
    status: spoor.status,
    inkomen: inkomenVan(uitkomst.F04, bronnen, context.peildatum, berekenbaar),
  };
  if (berekenbaar) prognose.prognose = prognoseVan(uitkomst, bronnen);
  prognose.uitleg = uitlegVan(uitkomst, berekenbaar);
  prognose.scenarios = scenariosVan(uitkomst, bronnen, berekenbaar);
  prognose.keuzeInstanties = keuzeInstantiesVan(uitkomst.standaardInstantie, bronnen, berekenbaar);
  prognose.acties = actiesVan(uitkomst, bronnen);
  prognose.spoor = spoor;
  return prognose;
}

export function createPrognoses({ store, operaton }) {
  async function getPrognose(request, env) {
    const { scenario, sessie } = ruimteVan(request, env);
    // Everything in the request is checked before the engine is called.
    leesJaar(request.params.belastingjaar);
    const instantie = leesInstantie(request.query);
    const nummer = leesRegelversie(request.query);
    const gegevens = await verzamelGegevens(scenario, store.lees(sessie, scenario));
    if (instantie !== undefined && !gegevens.bronnen.some((bron) => bron.bronId === instantie)) {
      throw nietGevonden();
    }

    try {
      const client = operaton(env);
      if (nummer !== undefined && !(await client.regelversies.versie(nummer))) {
        throw probleem(404, PROBLEMEN.geenRegelversie);
      }
      const { uitkomst, spoor } = await berekenPrognose(
        gegevens,
        { instantie, nummer },
        { client, teksten: spoorTeksten(gegevens.bronnen) }
      );
      return json(200, naarPrognose(uitkomst, spoor, gegevens));
    } catch (error) {
      if (!(error instanceof OperatonError)) throw error;
      // The name only: the engine's answer can quote input values.
      console.warn('[pa-api] rule engine unavailable, no forecast:', errorName(error));
      throw probleem(503, PROBLEMEN.berekeningNietBeschikbaar);
    }
  }

  return { getPrognose };
}
