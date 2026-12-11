// Screen 3 and 3b: the loonheffingskorting per income source with the signal of rule F11
// (GET /loonheffingskorting), and the citizen's answer for one source
// (PUT /loonheffingskorting/{bronId}); and one source's row without the rule engine
// (GET /loonheffingskorting/{bronId}, screen 3b).
//
// A row's status is what the source delivered, or the citizen's answer, which replaces it in
// the tab's sandbox (sources/gegevens.js records it as BURGER). Whether the credit is applied
// at more than one payer, and how many, is the decision's (F11); the API only adds its texts.
// When the rule engine cannot be reached, the rows are still given and `signaal` holds only
// `Deze uitleg is nu niet beschikbaar.` Nothing is changed at a payer.
import { json } from '../core/http.js';
import { LHK_ONBEKEND, lhkNaam, NIET_BESCHIKBAAR, REGELS } from '../mock/teksten.js';
import { verzamelGegevens } from '../sources/gegevens.js';
import { leesAanvraag, nietGevonden, onleesbaar, regelUitkomst, ruimteVan } from './gedeeld.js';

const LHK_STATUSSEN = ['JA', 'NEE', 'ONBEKEND'];
// The contract's `BronId` parameter.
const BRON_ID = /^b-[0-9a-z]{4}$/;

/** One source's row (contract `LhkRij`); never its payer id. */
function naarRij(bron, herkomst) {
  if (!LHK_STATUSSEN.includes(bron.lhkStatus)) {
    throw new Error(`Source ${bron.bronId} has no loonheffingskorting status`);
  }
  const oorsprong = herkomst[`bronnen[${bron.bronId}].lhkStatus`];
  const rij = {
    bronId: bron.bronId,
    naam: lhkNaam(bron.type, bron.uitvoerder),
    uitvoerder: bron.uitvoerder,
    status: bron.lhkStatus,
    herkomst: oorsprong.herkomst,
  };
  // The peildatum belongs to a status a source delivered (spec 3: `Volgens SVB · peildatum`).
  if (oorsprong.herkomst === 'BRON') rij.peildatum = oorsprong.peildatum;
  if (bron.lhkStatus === 'ONBEKEND') rij.tekst = LHK_ONBEKEND;
  return rij;
}

// The page needs F11, and every payer F11 names as unknown must be one of the sources sent;
// otherwise the outcome is not usable and the page shows the fallback text.
function ongeschiktF11({ F11 }, bronnen) {
  if (F11 === null) return 'F11';
  const ids = new Set(bronnen.map((bron) => bron.bronId));
  return F11.onbekend.every((bronId) => ids.has(bronId)) ? undefined : 'F11.onbekend';
}

// F11 as the page shows it: the text when the decision gives the signal, and the payers whose
// status it does not know (`onbekend`, their bronIds).
function signaalVan({ aantalJa, onbekend, signaal }, bronnen) {
  if (!signaal) return { meervoudigeLoonheffingskorting: false };
  const resultaat = { meervoudigeLoonheffingskorting: true, tekst: REGELS.F11.signaal(aantalJa) };
  if (onbekend.length > 0) {
    const uitvoerders = onbekend.map(
      (bronId) => bronnen.find((b) => b.bronId === bronId).uitvoerder
    );
    resultaat.aanvulling = REGELS.F11.aanvulling(uitvoerders);
  }
  return resultaat;
}

export function createLoonheffingskorting({ store, operaton }) {
  async function listLoonheffingskorting(request, env) {
    const { scenario, sessie } = ruimteVan(request, env);
    const gegevens = await verzamelGegevens(scenario, store.lees(sessie, scenario));
    const rijen = gegevens.bronnen.map((bron) => naarRij(bron, gegevens.herkomst));
    const uitkomst = await regelUitkomst(gegevens, operaton(env), (u) =>
      ongeschiktF11(u, gegevens.bronnen)
    );

    if (uitkomst === null) {
      return json(200, { uitlegBeschikbaar: false, rijen, signaal: { tekst: NIET_BESCHIKBAAR } });
    }
    return json(200, {
      uitlegBeschikbaar: true,
      rijen,
      signaal: signaalVan(uitkomst.F11, gegevens.bronnen),
    });
  }

  // One source's row, for screen 3b: source data or the citizen's answer, no rule outcome, so
  // the rule engine is not asked. An id that names no source in this tab, also a malformed
  // one, is 404: there is nothing to show.
  async function getLoonheffingskorting(request, env) {
    const { scenario, sessie } = ruimteVan(request, env);
    const { bronId } = request.params;
    if (!BRON_ID.test(bronId)) throw nietGevonden();
    const { bronnen, herkomst } = await verzamelGegevens(scenario, store.lees(sessie, scenario));
    const bron = bronnen.find((b) => b.bronId === bronId);
    if (!bron) throw nietGevonden();
    return json(200, naarRij(bron, herkomst));
  }

  async function setLoonheffingskorting(request, env) {
    const { scenario, sessie } = ruimteVan(request, env);
    const { bronId } = request.params;
    // Everything is checked before the sandbox is touched.
    if (!BRON_ID.test(bronId)) throw onleesbaar();
    const { status } = leesAanvraag(request.body, ['status']);
    if (!LHK_STATUSSEN.includes(status)) throw onleesbaar();
    const bekend = await verzamelGegevens(scenario, store.lees(sessie, scenario));
    if (!bekend.bronnen.some((bron) => bron.bronId === bronId)) throw nietGevonden();

    store.zetLhk(sessie, scenario, bronId, status);
    const { bronnen, herkomst } = await verzamelGegevens(scenario, store.lees(sessie, scenario));
    return json(
      200,
      naarRij(
        bronnen.find((bron) => bron.bronId === bronId),
        herkomst
      )
    );
  }

  return { listLoonheffingskorting, getLoonheffingskorting, setLoonheffingskorting };
}
