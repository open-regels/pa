// The published versions of the rules, read from the publication in TriplyDB that the TTL App
// makes (design `2026-12-19-published-versions-design.md`, "The API"). The answer is a checked
// list or an error, never half a list: PA calculates with the version that stands here as the
// current one, so a guess would put amounts under the wrong number.
//
// The request goes without a login and holds no personal data. An error names what is wrong,
// never the address, the query or the answer.
import { BESLISSING, OperatonError } from '../operaton/client.js';

const DIENST = 'https://regels.overheid.nl/services/pa-prognose-2026';
const STATUS = 'http://purl.org/adms/status/';
// The TTL App publishes an example as `UnderDevelopment`, and rules for real use as `Completed`.
const FICTIEF = { [`${STATUS}UnderDevelopment`]: true, [`${STATUS}Completed`]: false };
/** A version number, as the contract has it. */
export const NUMMER = /^20[0-9]{2}\.[1-9][0-9]{0,2}$/;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const TIMEOUT_MS = 5000;

// One row per version, as `publishedVersionsQuery` in the TTL App. What is missing is left
// unbound, so it can be refused here instead of a version silently staying out of the list.
const QUERY = `
PREFIX adms:  <http://www.w3.org/ns/adms#>
PREFIX cprmv: <https://standaarden.open-regels.nl/standards/cprmv/0.4.1#>
PREFIX dcat:  <http://www.w3.org/ns/dcat#>
PREFIX dct:   <http://purl.org/dc/terms/>
SELECT ?current ?version ?number ?deploymentId ?decisionKey ?issued ?notes ?status WHERE {
  <${DIENST}> dcat:hasVersion ?version .
  OPTIONAL { <${DIENST}> dcat:hasCurrentVersion ?current }
  OPTIONAL { ?version dcat:version ?number }
  OPTIONAL { ?version cprmv:deploymentId ?deploymentId }
  OPTIONAL { ?version dct:identifier ?decisionKey }
  OPTIONAL { ?version dct:issued ?issued }
  OPTIONAL { ?version adms:versionNotes ?notes }
  OPTIONAL { ?version adms:status ?status }
}
`.trim();

/**
 * The published versions cannot be read or relied on. An `OperatonError`, so every page that
 * copes with an engine that is down copes with this too.
 */
export class RegelversiesFout extends OperatonError {
  constructor(message) {
    super(message);
    this.name = 'RegelversiesFout';
  }
}

/**
 * @typedef {object} Versie
 * @property {string} nummer
 * @property {boolean} huidig
 * @property {string} gepubliceerdOp  ISO date
 * @property {string} [wijziging]     what changed, for the citizen
 * @property {boolean} fictief        an example with made-up rules
 * @property {string} [deploymentId]  the deployment on the engine; absent in the recorded list
 */

const isHttps = (url) => URL.canParse(url ?? '') && new URL(url).protocol === 'https:';

// A date that does not exist is refused: the parse fails (2026-13-41) or gives another day, as
// 2 March for 2026-02-30.
const isDatum = (tekst) => {
  if (typeof tekst !== 'string' || !DATUM.test(tekst)) return false;
  const datum = new Date(`${tekst}T00:00:00Z`);
  return !Number.isNaN(datum.getTime()) && datum.toISOString().startsWith(tekst);
};

const isTekst = (waarde) => typeof waarde === 'string' && waarde !== '';

function naarVersie(rij) {
  const waarde = (naam) => rij?.[naam]?.value;
  const nummer = waarde('number');
  if (!isTekst(nummer) || !NUMMER.test(nummer)) {
    throw new RegelversiesFout('A published version has no valid number');
  }
  const ongeldig = (deel) =>
    new RegelversiesFout(`Published version ${nummer} has no valid ${deel}`);
  if (!isTekst(waarde('deploymentId'))) throw ongeldig('deployment');
  if (waarde('decisionKey') !== BESLISSING) throw ongeldig('decision key');
  if (!isDatum(waarde('issued'))) throw ongeldig('date');
  // Missing is never "no": without a status it is not known whether the rules are real.
  const status = waarde('status');
  if (!isTekst(status) || !Object.hasOwn(FICTIEF, status)) throw ongeldig('status');

  const versie = {
    nummer,
    huidig: isTekst(waarde('current')) && waarde('current') === waarde('version'),
    gepubliceerdOp: waarde('issued'),
    fictief: FICTIEF[status],
    deploymentId: waarde('deploymentId'),
  };
  if (isTekst(waarde('notes'))) versie.wijziging = waarde('notes');
  return versie;
}

// 2026.10 is newer than 2026.9.
function nieuwsteEerst(a, b) {
  const [jaarA, volgnummerA] = a.nummer.split('.').map(Number);
  const [jaarB, volgnummerB] = b.nummer.split('.').map(Number);
  return jaarB - jaarA || volgnummerB - volgnummerA;
}

function naarLijst(rijen) {
  if (!Array.isArray(rijen)) throw new RegelversiesFout('The published versions came without rows');
  const versies = rijen.map(naarVersie);
  // A property with two values, or a second graph with this service, gives a version twice.
  if (new Set(versies.map((versie) => versie.nummer)).size !== versies.length) {
    throw new RegelversiesFout('A version number is published more than once');
  }
  if (versies.filter((versie) => versie.huidig).length !== 1) {
    throw new RegelversiesFout('The publication does not have one current version');
  }
  return versies.sort(nieuwsteEerst);
}

/**
 * Reads the versions of PA's rules, the newest number first.
 *
 * @param {object} p
 * @param {string} p.url         the SPARQL address, `https:` only
 * @param {typeof globalThis.fetch} [p.fetch]
 * @param {number} [p.timeoutMs]
 * @returns {Promise<Versie[]>}
 * @throws {RegelversiesFout}
 */
export async function leesPublicatie({ url, fetch = globalThis.fetch, timeoutMs = TIMEOUT_MS }) {
  if (!isHttps(url)) {
    throw new RegelversiesFout('REGELVERSIES_SPARQL_URL is not set to an https address');
  }
  let antwoord;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/sparql-query',
        Accept: 'application/sparql-results+json',
      },
      body: QUERY,
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'error',
    });
    if (!response.ok) {
      throw new RegelversiesFout(`Reading the published versions failed (${response.status})`);
    }
    antwoord = await response.json();
  } catch (error) {
    if (error instanceof RegelversiesFout) throw error;
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new RegelversiesFout(`The published versions did not come within ${timeoutMs} ms`);
    }
    if (error instanceof SyntaxError) {
      throw new RegelversiesFout('The published versions came in another form than JSON');
    }
    throw new RegelversiesFout(
      `The published versions could not be reached (${error?.name ?? 'Error'})`
    );
  }
  return naarLijst(antwoord?.results?.bindings);
}
