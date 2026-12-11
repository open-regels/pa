// Building blocks the resources share: the scenario and sandbox of a request, reading a JSON
// body, the rule engine call for the rule texts, and mapping a source to what a page shows.
import { errorName, ProblemError } from '../core/http.js';
import { resolveScenario } from '../core/scenario.js';
import { resolveSessie } from '../core/session.js';
import { PROBLEMEN } from '../mock/teksten.js';
import { OperatonError } from '../operaton/client.js';
import { berekenPrognose } from '../rekenen/prognose.js';

/** The scenario (default `bram`) and sandbox session of a request. */
export const ruimteVan = (request, env) => ({
  scenario: resolveScenario(request.headers, env),
  sessie: resolveSessie(request.headers),
});

const probleem = (status, { title, burgerActie }) =>
  new ProblemError(status, title, undefined, burgerActie);

/** 400 for a request that cannot be read (contract, components/responses/BadRequest). */
export const onleesbaar = () => probleem(400, PROBLEMEN.onleesbaar);

/** 404 for an income source that is not in this tab (contract, setLoonheffingskorting). */
export const nietGevonden = () => probleem(404, PROBLEMEN.nietGevonden);

const isGewoonObject = (waarde) =>
  typeof waarde === 'object' && waarde !== null && !Array.isArray(waarde);

/**
 * The request body as a JSON object, with only the given fields. The hosts pass the body as
 * text; a body that is already an object is taken as it is. Anything else is a 400.
 */
export function leesAanvraag(body, velden) {
  let aanvraag = body;
  if (typeof body === 'string') {
    try {
      aanvraag = JSON.parse(body);
    } catch {
      throw onleesbaar();
    }
  }
  if (!isGewoonObject(aanvraag)) throw onleesbaar();
  if (Object.keys(aanvraag).some((veld) => !velden.includes(veld))) throw onleesbaar();
  return aanvraag;
}

// The resources need only the decision's outcome. berekenPrognose also builds the trace, which
// none of their responses carries, so it gets texts that only name their code; getPrognose
// (plan Task 12) passes the citizen-facing texts from mock/teksten.js.
const ALLEEN_CODES = {
  gegeven: (gegeven) => gegeven,
  parameter: (code) => code,
  regel: (regel) => ({ omschrijving: regel, grondslag: regel, uitkomstTekst: regel }),
  reden: ({ code }) => code,
  waarde: () => undefined,
};

/**
 * The decision's outcome for the gathered data, or null when the rule engine cannot be reached
 * (contract: the page then shows `Deze uitleg is nu niet beschikbaar.`). Only an engine failure
 * is caught; any other error is a fault and becomes a 500.
 *
 * The client checks the shape of the rule outputs (operaton/client.js). `controleer` adds what
 * only the resource knows: which outputs it needs (a null one is unavailable too) and whether
 * they fit the data sent. It returns the part that does not, or undefined.
 */
export async function regelUitkomst(gegevens, client, controleer = () => undefined) {
  try {
    const { uitkomst } = await berekenPrognose(gegevens, {}, { client, teksten: ALLEEN_CODES });
    const deel = controleer(uitkomst);
    if (deel) throw new OperatonError(`The decision gave no usable ${deel}`);
    return uitkomst;
  } catch (error) {
    if (!(error instanceof OperatonError)) throw error;
    // The name only: the engine's answer can quote input values.
    console.warn('[pa-api] rule engine unavailable, rule texts left out:', errorName(error));
    return null;
  }
}
