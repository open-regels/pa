// The Operaton client: the only place where the PA talks to the rule engine. It evaluates the
// entry decision `pa_prognose_2026` in exactly the version that is published (regels/), never
// the newest one on the engine, and the trace names the version that computed the result.
//
// Safety rules, as the DMN test helper (api/test/dmn/engine.js):
// - credentials go only to an engine on `localhost` or `127.0.0.1` (the local Operaton); a
//   public engine gets no Authorization header at all;
// - every request has a timeout (10 s) and refuses redirects, so credentials never follow one;
// - an error carries the HTTP status, the engine's error type and the leading engine code of
//   its message (`ENGINE-22004`) only. The engine's message itself can quote input values,
//   so it is never kept; nor is the cause of a network failure (its text may name the address).
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const DEFAULT_BASE_URL = 'http://localhost:8081/engine-rest';
const TIMEOUT_MS = 10_000;
const ENGINE_CODE = /^([A-Z]+-\d+)\b/;

export const BESLISSING = 'pa_prognose_2026';

// The parts of the entry decision's result context (plan Task 17) the trace reads. A part
// may be null (the decision gave no outcome), but it must be there.
const UITKOMST_DELEN = [
  'parameters',
  'F01',
  'F02',
  'F03',
  'F04',
  'F05',
  'F06',
  'F07',
  'F08',
  'F09',
  'scenarios',
  'F11',
  'F12',
];

/**
 * A failure of the rule engine. `status` is the HTTP status when there was an answer; `type`
 * and `code` are the engine's error type and code when it gave them. Nothing else is kept.
 */
export class OperatonError extends Error {
  constructor(message, { status, type, code } = {}) {
    super(message);
    this.name = 'OperatonError';
    if (status !== undefined) this.status = status;
    if (type !== undefined) this.type = type;
    if (code !== undefined) this.code = code;
  }
}

/** Whether the engine runs on this machine (or in the CI job), not in public. */
export const isLocal = (baseUrl) => LOCAL_HOSTS.has(new URL(baseUrl).hostname);

/**
 * The engine's address from the environment (`OPERATON_BASE_URL`, default the local engine)
 * and, for a local engine only, the login (`OPERATON_USER`, `OPERATON_PASSWORD`, default the
 * demo login of the local Operaton).
 */
export function operatonConfig(env = process.env) {
  const baseUrl = (env.OPERATON_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
  if (!isLocal(baseUrl)) return { baseUrl };
  return {
    baseUrl,
    user: env.OPERATON_USER || 'demo',
    password: env.OPERATON_PASSWORD || 'demo',
  };
}

function headers({ baseUrl, user, password }, extra = {}) {
  if (!isLocal(baseUrl) || user === undefined || password === undefined) return { ...extra };
  const token = Buffer.from(`${user}:${password}`).toString('base64');
  return { ...extra, Authorization: `Basic ${token}` };
}

// The status, the engine's error type and the leading code of its message; never the message.
async function engineFout(response, wat) {
  const details = { status: response.status };
  try {
    const { type, message } = await response.json();
    if (typeof type === 'string' && /^[A-Za-z][\w.$]*$/.test(type)) details.type = type;
    const code = typeof message === 'string' ? ENGINE_CODE.exec(message)?.[1] : undefined;
    if (code) details.code = code;
  } catch {
    // No JSON body: the status alone.
  }
  const delen = [details.status, details.type, details.code].filter(Boolean).join(' ');
  return new OperatonError(`${wat} failed (${delen})`, details);
}

/** One request to the engine, with the safety rules above. Answers the parsed JSON body. */
async function request(cfg, path, init, wat) {
  const { baseUrl, fetch = globalThis.fetch, timeoutMs = TIMEOUT_MS } = cfg;
  let response;
  try {
    response = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'error',
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new OperatonError(`${wat}: the engine did not answer within ${timeoutMs} ms`);
    }
    throw new OperatonError(`${wat}: the engine could not be reached (${error?.name ?? 'Error'})`);
  }
  if (!response.ok) throw await engineFout(response, wat);
  try {
    return await response.json();
  } catch {
    throw new OperatonError(`${wat}: the engine's answer is not JSON`, {
      status: response.status,
    });
  }
}

const isObject = (waarde) =>
  waarde !== null && typeof waarde === 'object' && !Array.isArray(waarde);

// A reason or missing item of F12, as the trace reads it: a code, or `{ code, bronId? }`.
// Whether there is a text for the code is the resource's check, not the client's.
const isReden = (reden) =>
  typeof reden === 'string' ||
  (isObject(reden) &&
    typeof reden.code === 'string' &&
    (reden.bronId === undefined || reden.bronId === null || typeof reden.bronId === 'string'));

// The first part of the result that is not as the trace needs it, or undefined.
function ongeldigDeel(uitkomst) {
  if (!isObject(uitkomst)) return 'result context';
  const ontbreekt = UITKOMST_DELEN.find((deel) => !(deel in uitkomst));
  if (ontbreekt) return ontbreekt;
  const { F12, parameters } = uitkomst;
  if (typeof F12?.status !== 'string') return 'F12.status';
  if (!Array.isArray(F12.redenen) || !F12.redenen.every(isReden)) return 'F12.redenen';
  if (!Array.isArray(F12.ontbrekend) || !F12.ontbrekend.every(isReden)) return 'F12.ontbrekend';
  if (typeof parameters?.id !== 'string') return 'parameters.id';
  if (typeof parameters.bevestigd !== 'boolean') return 'parameters.bevestigd';
  if (!Array.isArray(parameters.waarden)) return 'parameters.waarden';
  if (
    !parameters.waarden.every(
      (w) => isObject(w) && Array.isArray(w.bronnen) && w.bronnen.every(isObject)
    )
  ) {
    return 'parameters.waarden[].bronnen';
  }
  return ongeldigeRegel(uitkomst);
}

const isGetal = (waarde) => typeof waarde === 'number' && Number.isFinite(waarde);
const BRON_ID = /^b-[0-9a-z]{4}$/;

// The rule outputs the resources read (F01, F02, F11), when the decision gave them: a part
// may still be null, and a resource that needs one treats null as unavailable. A malformed
// part is an engine failure, so the page shows `Deze uitleg is nu niet beschikbaar.`
function ongeldigeRegel({ F01, F02, F11 }) {
  if (F01 !== null) {
    if (!isObject(F01) || typeof F01.binnenScope !== 'boolean') return 'F01.binnenScope';
    if (F01.reden !== null && F01.reden !== undefined && typeof F01.reden !== 'string') {
      return 'F01.reden';
    }
  }
  if (F02 !== null) {
    if (!isObject(F02) || typeof F02.aowHeelJaar !== 'boolean') return 'F02.aowHeelJaar';
    if (F02.aowHeelJaar && !isGetal(F02.eersteSchijfGrens)) return 'F02.eersteSchijfGrens';
  }
  if (F11 !== null) {
    if (!isObject(F11) || typeof F11.signaal !== 'boolean') return 'F11.signaal';
    if (!Number.isInteger(F11.aantalJa) || F11.aantalJa < 0) return 'F11.aantalJa';
    if (
      !Array.isArray(F11.onbekend) ||
      !F11.onbekend.every((id) => typeof id === 'string' && BRON_ID.test(id))
    ) {
      return 'F11.onbekend';
    }
  }
  return undefined;
}

/**
 * Evaluates one deployed version of the decision, by its definition id, with the variables of
 * `toVariables`, and returns its result context (the `Uitkomst`). Throws an `OperatonError` on
 * a non-2xx answer, a timeout, anything but exactly one result with one output, and a result
 * without the parts the trace reads (among them the status of rule F12, `F12.status`).
 */
export async function evaluateDefinition(variables, definitieId, cfg) {
  const wat = `Evaluation of ${BESLISSING}`;
  const results = await request(
    cfg,
    `/decision-definition/${encodeURIComponent(definitieId)}/evaluate`,
    {
      method: 'POST',
      headers: headers(cfg, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ variables }),
    },
    wat
  );
  if (!Array.isArray(results) || results.length !== 1) {
    const aantal = Array.isArray(results) ? results.length : 'no list of';
    throw new OperatonError(`${wat} gave ${aantal} results, expected 1`);
  }
  const outputs = Object.values(results[0] ?? {});
  if (outputs.length !== 1) {
    throw new OperatonError(`${wat} gave ${outputs.length} outputs, expected 1`);
  }
  const uitkomst = outputs[0]?.value;
  const deel = ongeldigDeel(uitkomst);
  if (deel) throw new OperatonError(`${wat} gave a result without a valid ${deel}`);
  return uitkomst;
}

/**
 * The definition on the engine of one published version: `{ versie, definitieId }`, `versie` the
 * engine's own number. A published version is found by its deployment; its version tag must be
 * the published number, or amounts would appear under the wrong version. The recorded list of a
 * local engine names no deployment: there the newest definition with the tag is taken.
 */
export async function zoekDefinitie({ nummer, deploymentId }, cfg) {
  const wat = `Reading version ${nummer} of ${BESLISSING}`;
  if (deploymentId === undefined && !isLocal(cfg.baseUrl)) {
    throw new OperatonError(`${wat}: the version names no deployment`);
  }
  const zoek = new URLSearchParams(
    deploymentId === undefined
      ? {
          key: BESLISSING,
          versionTag: nummer,
          sortBy: 'version',
          sortOrder: 'desc',
          maxResults: '1',
        }
      : { deploymentId, key: BESLISSING }
  );
  const definities = await request(
    cfg,
    `/decision-definition?${zoek}`,
    { method: 'GET', headers: headers(cfg, { Accept: 'application/json' }) },
    wat
  );
  if (!Array.isArray(definities) || definities.length !== 1) {
    throw new OperatonError(`${wat}: the engine does not have exactly one definition`);
  }
  const [definitie] = definities;
  if (definitie?.key !== BESLISSING || definitie.versionTag !== nummer) {
    throw new OperatonError(`${wat}: the deployment holds another decision or version`);
  }
  if (!Number.isInteger(definitie.version) || typeof definitie.id !== 'string') {
    throw new OperatonError(`${wat}: the answer has no version and id`);
  }
  return { versie: definitie.version, definitieId: definitie.id };
}

/**
 * Evaluates one published version (`Versie` of regels/publicatie.js), by its definition id:
 * `{ uitkomst, regelversie }`, with in `regelversie` what the trace says about the version.
 */
export async function evaluatePrognose(variables, versie, cfg) {
  const definitie = await zoekDefinitie(versie, cfg);
  return {
    uitkomst: await evaluateDefinition(variables, definitie.definitieId, cfg),
    regelversie: {
      nummer: versie.nummer,
      huidig: versie.huidig,
      fictief: versie.fictief,
      ...definitie,
    },
  };
}

/**
 * A client bound to one engine and one list of published versions (`createRegelversies`). Without
 * a `nummer` it evaluates the current version. The list is asked for at every evaluation, so a
 * new publication counts without a restart.
 */
export const createOperatonClient = (cfg, { regelversies }) => ({
  async evaluatePrognose(variables, { nummer } = {}) {
    const versie = await regelversies.versie(nummer);
    if (!versie) throw new OperatonError(`No such version of ${BESLISSING} is published`);
    return evaluatePrognose(variables, versie, cfg);
  },
  regelversies,
});
