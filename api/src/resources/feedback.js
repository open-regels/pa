// Feedback from the test band (acc only): the spam protection (an ALTCHA challenge the
// browser solves before it may send feedback, and the check of the solution) and
// POST /feedback, which turns a message into a GitLab work item in showcases/pa. Without
// ALTCHA_HMAC_KEY the form stays closed (503), never open.
import { createHash, randomBytes } from 'node:crypto';

import { createChallenge, verifySolution } from 'altcha-lib/v1';

import { errorName, getHeader, json, ProblemError } from '../core/http.js';
import { vandaag } from '../core/tijd.js';
import { PROBLEMEN } from '../mock/teksten.js';
import { feedbackOmgeving } from './feedbackOmgeving.js';
import { GitlabFout, maakIssue, uploadAfbeelding } from './gitlab.js';

const MAX_NUMBER = 100_000;
const GELDIG_MS = 10 * 60_000;

/** The 503 when a setting the form needs is missing: the form fails closed. */
export const nietBeschikbaar = () => {
  const { title, burgerActie } = PROBLEMEN.feedbackNietBeschikbaar;
  return new ProblemError(503, title, undefined, burgerActie);
};

/**
 * The feedback handlers, by contract operationId; `createHandlers` spreads them in. They hold no
 * state: the settings come from `env` on every request.
 */
export function createFeedbackResource() {
  return {
    /** GET /feedback/uitdaging: a signed ALTCHA challenge (protocol v1), valid for ten minutes. */
    async getFeedbackUitdaging(request, env) {
      feedbackOmgeving(env);
      const hmacKey = env?.ALTCHA_HMAC_KEY;
      if (!hmacKey) throw nietBeschikbaar();
      const uitdaging = await createChallenge({
        hmacKey,
        maxNumber: MAX_NUMBER,
        expires: new Date(Date.now() + GELDIG_MS),
      });
      return json(200, uitdaging);
    },

    /** POST /feedback: a work item in GitLab, answered with its number (201). */
    createFeedback: stuurFeedback,
  };
}

/**
 * Whether `payload` is a solved, unexpired challenge signed with this environment's key.
 * False when the key or the payload is missing, and for a payload the library cannot check
 * (it throws on an unknown algorithm): a forged payload is a refusal, not a 500.
 */
export async function verifieerAltcha(payload, env) {
  const hmacKey = env?.ALTCHA_HMAC_KEY;
  if (!hmacKey || !payload) return false;
  try {
    return await verifySolution(payload, hmacKey, true);
  } catch {
    return false;
  }
}

// Limits from the contract (FeedbackMelding). The body cap (LVG's) covers four images of the
// largest size as base64 (4 × 2 800 000) plus the text, not five (14 000 000): five images
// at the cap answer 413. Static Web Apps accepts requests up to 30 MB.
const MAX_BODY = 12_000_000;
const MAX_NAAM = 100;
const MAX_EMAIL = 200;
const MAX_BESCHRIJVING = 5000;
const MAX_AFBEELDINGEN = 5;
const MAX_BESTANDSNAAM = 200;
const MAX_INHOUD = 2_800_000;
const MAX_CONTEXT = 300;
const CONTEXT_VELDEN = ['pagina', 'scenario', 'build', 'site', 'browser'];
const DEFAULT_GITLAB = 'https://git.open-regels.nl';

// One deadline across all GitLab calls, under the 45 seconds Static Web Apps give an API
// request; each call also keeps its own timeout (15 s per upload, 10 s for the issue).
const DEADLINE_MS = 40_000;
let deadlineMs = DEADLINE_MS;

/** Shortens the overall deadline in tests; without an argument it is 40 seconds again. */
export function setFeedbackDeadlineForTests(ms = DEADLINE_MS) {
  deadlineMs = ms;
}

// The same check as the contract's `format: email` (ajv-formats, full mode).
const EMAIL =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

// The first bytes of each image type the form may send.
const MAGIC = {
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/jpeg': [0xff, 0xd8, 0xff],
};

const probleem = (status, { title, burgerActie }) =>
  new ProblemError(status, title, undefined, burgerActie);

const ongeldig = () => probleem(400, PROBLEMEN.feedbackOngeldig);
const teGroot = () => probleem(413, PROBLEMEN.feedbackTeGroot);
const teVaak = () => probleem(429, PROBLEMEN.feedbackTeVaak);
const nietGecontroleerd = () => probleem(429, PROBLEMEN.feedbackNietGecontroleerd);

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const isTekst = (value, max, min = 0) =>
  typeof value === 'string' && value.length >= min && value.length <= max;

const optioneel = (value, check) => value === undefined || check(value);

// Base64 that decodes and encodes back to the same text (Buffer.from skips what it cannot
// read, so the round trip is the check), to bytes that start like the claimed image type.
function leesAfbeelding(afbeelding) {
  if (!isObject(afbeelding)) throw ongeldig();
  const { bestandsnaam, mediatype, inhoud } = afbeelding;
  if (!isTekst(bestandsnaam, MAX_BESTANDSNAAM) || !Object.hasOwn(MAGIC, mediatype)) {
    throw ongeldig();
  }
  if (!isTekst(inhoud, MAX_INHOUD, 1)) throw ongeldig();
  const bytes = Buffer.from(inhoud, 'base64');
  if (bytes.toString('base64') !== inhoud) throw ongeldig();
  if (!MAGIC[mediatype].every((byte, i) => bytes[i] === byte)) throw ongeldig();
  return { bestandsnaam, mediatype, bytes };
}

/** The request as FeedbackMelding, or a 400. Only the fields of the contract are kept. */
function leesMelding(body) {
  let melding = body;
  if (typeof body === 'string') {
    try {
      melding = JSON.parse(body);
    } catch {
      throw ongeldig();
    }
  }
  if (!isObject(melding)) throw ongeldig();
  const { naam, email, beschrijving, schermafbeeldingen, context, altcha } = melding;
  if (!optioneel(naam, (v) => isTekst(v, MAX_NAAM))) throw ongeldig();
  if (!optioneel(email, (v) => isTekst(v, MAX_EMAIL) && EMAIL.test(v))) throw ongeldig();
  if (!isTekst(beschrijving, MAX_BESCHRIJVING, 1) || !/\S/.test(beschrijving)) throw ongeldig();
  if (!optioneel(altcha, (v) => typeof v === 'string')) throw ongeldig();
  if (!isObject(context) || !CONTEXT_VELDEN.every((veld) => isTekst(context[veld], MAX_CONTEXT))) {
    throw ongeldig();
  }
  const lijst = schermafbeeldingen ?? [];
  if (!Array.isArray(lijst) || lijst.length > MAX_AFBEELDINGEN) throw ongeldig();
  return {
    naam,
    email,
    beschrijving,
    altcha,
    context: Object.fromEntries(CONTEXT_VELDEN.map((veld) => [veld, context[veld]])),
    afbeeldingen: lijst.map(leesAfbeelding),
  };
}

// Rate limit: 10 accepted messages per client address per 15 minutes, per instance. The
// address is the first one in X-Forwarded-For, which the client can set, and the serverless
// host runs several instances and restarts them: this limit alone is no guarantee. The
// single-use ALTCHA solutions below are the main brake. Addresses are kept as a salted
// SHA-256 hash, never as the address; the salt lives only in this process.
const VENSTER_MS = 15 * 60_000;
const MAX_PER_VENSTER = 10;
const MAX_ADRESSEN = 10_000;
const zout = randomBytes(16);
const verzonden = new Map();

// Used ALTCHA solutions, by the challenge's signature, with the moment they can be forgotten:
// a solution is accepted once. Per instance, like the rate limit. Challenges are valid for
// GELDIG_MS, so a solution used now has expired by then at the latest.
const MAX_OPLOSSINGEN = 10_000;
const gebruikt = new Map();

/** Empties the rate limit and the record of used ALTCHA solutions. */
export function resetFeedbackForTests() {
  verzonden.clear();
  gebruikt.clear();
}

export const feedbackSleutelsForTests = () => [...verzonden.keys()];

export const gebruikteOplossingenForTests = () => gebruikt.size;

// The signature of a payload that verifySolution accepted: base64 of JSON. A payload that is
// re-encoded (other key order, other spacing) keeps its signature, so the signature is the key.
function handtekening(payload) {
  try {
    const { signature } = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
    return typeof signature === 'string' ? signature : undefined;
  } catch {
    return undefined;
  }
}

/** Records a verified solution as used; false when it was used before (or has no signature). */
function eenmalig(payload) {
  const nu = Date.now();
  for (const [sleutel, verloopt] of gebruikt) {
    if (verloopt <= nu) gebruikt.delete(sleutel);
  }
  const sleutel = handtekening(payload);
  if (!sleutel || gebruikt.has(sleutel)) return false;
  gebruikt.set(sleutel, nu + GELDIG_MS);
  for (const oudste of gebruikt.keys()) {
    if (gebruikt.size <= MAX_OPLOSSINGEN) break;
    gebruikt.delete(oudste);
  }
  return true;
}

// The first address of X-Forwarded-For, without a port (Azure adds one to IPv4).
function clientAdres(request) {
  const eerste = (getHeader(request.headers, 'x-forwarded-for') ?? '').split(',')[0].trim();
  const ipv4 = eerste.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (ipv4) return ipv4[1];
  const ipv6 = eerste.match(/^\[([^\]]+)\](?::\d+)?$/);
  return ipv6 ? ipv6[1] : eerste;
}

function telAanvraag(request) {
  const sleutel = createHash('sha256').update(zout).update(clientAdres(request)).digest('hex');
  const nu = Date.now();
  const recent = (verzonden.get(sleutel) ?? []).filter((moment) => nu - moment < VENSTER_MS);
  if (recent.length >= MAX_PER_VENSTER) throw teVaak();
  verzonden.delete(sleutel);
  verzonden.set(sleutel, [...recent, nu]);
  for (const oudste of verzonden.keys()) {
    if (verzonden.size <= MAX_ADRESSEN) break;
    verzonden.delete(oudste);
  }
}

// GitLab runs quick actions (`/label`, `/assign`, `/confidential` …) in a description created
// through the API, with the token's rights, and notifies whoever an `@` names. A zero-width
// space before a `/` that starts a line stops quick actions. One right after every `@` stops
// mentions: GitLab's user reference needs a name character directly after the `@`, and a space
// before it would not do (it is no word character, so `@all` would still match, and an e-mail
// address would become a reference). The text reads the same.
const ZWSP = '\u200B';
const neutraal = (tekst) =>
  tekst.replace(/@/g, `@${ZWSP}`).replace(/^([^\S\r\n]*)\//gm, `$1${ZWSP}/`);

// A table cell on one line: a | would end the cell, a line break the table.
const cel = (waarde) =>
  waarde
    ? neutraal(
        String(waarde)
          .replace(/\|/g, '\\|')
          .replace(/\r\n|[\r\n]/g, ' ')
      )
    : '—';

/** The issue title: `[Feedback] ` and the first 60 characters of the description, on one line. */
export function issueTitel(beschrijving) {
  const regel = beschrijving.replace(/\s+/g, ' ').trim();
  return `[Feedback] ${Array.from(regel).slice(0, 60).join('').trimEnd()}`;
}

/**
 * The issue body: a table with who sent it and where from, then the description as it is
 * (GitLab sanitises Markdown; the project is internal), then the screenshots.
 */
export function issueTekst(melding, omgeving, datum, afbeeldingen) {
  const { context } = melding;
  const rijen = [
    ['Naam', melding.naam],
    ['E-mailadres', melding.email],
    ['Datum', datum],
    ['Omgeving', omgeving],
    ['Site', context.site],
    ['Pagina', context.pagina],
    ['Scenario', context.scenario],
    ['Build', context.build],
    ['Browser', context.browser],
  ];
  const delen = [
    [
      '| Veld | Waarde |',
      '|---|---|',
      ...rijen.map(([veld, waarde]) => `| ${veld} | ${cel(waarde)} |`),
    ].join('\n'),
    `## Beschrijving\n\n${neutraal(melding.beschrijving)}`,
  ];
  if (afbeeldingen.length > 0) delen.push(`## Schermafbeeldingen\n\n${afbeeldingen.join('\n\n')}`);
  return delen.join('\n\n');
}

// vandaag() is YYYY-MM-DD; the issue shows dd-mm-jjjj, as people in the Netherlands write it.
const datumNl = () => vandaag().split('-').reverse().join('-');

// POST /feedback: checks the message, the rate limit and the ALTCHA solution, uploads the
// screenshots to GitLab one by one, then creates the issue, and answers 201 with its number.
// An ALTCHA solution is accepted once: it is recorded as used before GitLab is called, so a
// GitLab failure spends it too, and a replay gets the same 429 as a failed check.
// Logs carry a status or an error name only, never what the tester typed.
async function stuurFeedback(request, env) {
  const omgeving = feedbackOmgeving(env);
  if (typeof request.body === 'string' && request.body.length > MAX_BODY) throw teGroot();
  const melding = leesMelding(request.body);
  telAanvraag(request);

  if (!env.ALTCHA_HMAC_KEY) throw nietBeschikbaar();
  if (!(await verifieerAltcha(melding.altcha, env))) throw nietGecontroleerd();
  if (!eenmalig(melding.altcha)) throw nietGecontroleerd();

  if (!env.GITLAB_TOKEN || !env.GITLAB_PROJECT_PATH) throw nietBeschikbaar();
  const config = {
    token: env.GITLAB_TOKEN,
    projectPad: env.GITLAB_PROJECT_PATH,
    basisUrl: env.GITLAB_BASE_URL || DEFAULT_GITLAB,
    signal: AbortSignal.timeout(deadlineMs),
  };

  try {
    const afbeeldingen = [];
    for (const afbeelding of melding.afbeeldingen) {
      afbeeldingen.push(await uploadAfbeelding(config, afbeelding));
    }
    const nummer = await maakIssue(config, {
      titel: issueTitel(melding.beschrijving),
      beschrijving: issueTekst(melding, omgeving, datumNl(), afbeeldingen),
      labels: ['Feedback', omgeving],
    });
    return json(201, { nummer });
  } catch (error) {
    console.error(
      '[pa-api] feedback:',
      error instanceof GitlabFout ? `GitLab answered ${error.status}` : errorName(error)
    );
    throw nietBeschikbaar();
  }
}
