// Screen 1b: the person data the calculation depends on, each with its source and peildatum,
// and the texts of rules F01 and F02 (GET /situatie).
//
// The person data comes from the sources; whether the citizen is within scope (F01) and the
// first bracket limit (F02) come from the decision. When the rule engine cannot be reached,
// the person data is still given, with `uitlegBeschikbaar: false`, the single text
// `Deze uitleg is nu niet beschikbaar.` and no `binnenScope` (unknown, never false).
import { json } from '../core/http.js';
import { NIET_BESCHIKBAAR, REGELS } from '../mock/teksten.js';
import { PERSOON_ID } from '../mock/scenarios.js';
import { verzamelGegevens } from '../sources/gegevens.js';
import { regelUitkomst, ruimteVan } from './gedeeld.js';

// In the order of the contract's `Persoon`.
const PERSOON = ['geboortedatum', 'aowIngangsdatum', 'fiscalePartner', 'fiscaleWoonplaats'];

// Each value with the source and peildatum it was recorded with; a value a source did not
// deliver is left out.
function persoonVan({ persoon, herkomst }) {
  const resultaat = { id: PERSOON_ID };
  for (const veld of PERSOON) {
    if (persoon[veld] === null) continue;
    const { bron, peildatum } = herkomst[`persoon.${veld}`];
    resultaat[veld] = { waarde: persoon[veld], bron, peildatum };
  }
  return resultaat;
}

// Whether there is a text for the F01 reason; checked before use, so an unknown, null or
// prototype code (`toString`) never reaches a lookup.
const heeftTekst = (reden) => typeof reden === 'string' && Object.hasOwn(REGELS.F01.buiten, reden);

// The F01 output this page can explain: present, and out of scope only with a reason it has a
// text for. Anything else is unusable engine output and takes the fallback.
const ongeschiktF01 = ({ F01 }) => {
  if (F01 === null) return 'F01';
  if (!F01.binnenScope && !heeftTekst(F01.reden)) return 'F01.reden';
  return undefined;
};

function f01Tekst({ binnenScope, reden }) {
  return binnenScope ? REGELS.F01.binnen() : REGELS.F01.buiten[reden]();
}

// The F02 text the spec has is for the AOW age all year; for another outcome it has none, so
// no F02 text is given then.
function uitlegVan({ F01, F02 }) {
  const uitleg = [{ code: 'F01', tekst: f01Tekst(F01) }];
  if (F02?.aowHeelJaar === true) {
    uitleg.push({ code: 'F02', tekst: REGELS.F02.aow(F02.eersteSchijfGrens) });
  }
  return uitleg;
}

export function createSituatie({ store, operaton }) {
  async function getSituatie(request, env) {
    const { scenario, sessie } = ruimteVan(request, env);
    // The decision gets the same data as the forecast, the tab's sandbox included: F01 looks
    // at every income source.
    const gegevens = await verzamelGegevens(scenario, store.lees(sessie, scenario));
    const persoon = persoonVan(gegevens);
    // The page needs a usable F01 (F02 may be null).
    const uitkomst = await regelUitkomst(gegevens, operaton(env), ongeschiktF01);

    if (uitkomst === null) {
      return json(200, {
        persoon,
        uitlegBeschikbaar: false,
        uitleg: [{ code: 'NIET_BESCHIKBAAR', tekst: NIET_BESCHIKBAAR }],
        acties: [],
      });
    }
    return json(200, {
      persoon,
      uitlegBeschikbaar: true,
      binnenScope: uitkomst.F01.binnenScope,
      uitleg: uitlegVan(uitkomst),
      acties: [],
    });
  }

  return { getSituatie };
}
