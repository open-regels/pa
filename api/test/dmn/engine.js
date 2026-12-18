// Test helper for the DMN tests: deploys fixtures to, and evaluates decisions on, a LOCAL
// Operaton engine. It refuses any other host, so tests never touch the public engine, and it
// sends the credentials only to localhost. Neither credentials nor request bodies are logged.
//
// Every evaluation is also done by edge-rule-engine, on the model this test file deployed and the
// same input; any difference throws (vergelijk.js). So every DMN test compares the two engines.
import { readFile } from 'node:fs/promises';

import { isOnthouden, onthoud, vergelijkFout, vergelijkUitkomst } from './vergelijk.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const FIXTURES = new URL('./fixtures/', import.meta.url);

export function engineConfig() {
  return {
    baseUrl: (process.env.OPERATON_BASE_URL ?? 'http://localhost:8081/engine-rest').replace(
      /\/+$/,
      ''
    ),
    user: process.env.OPERATON_USER ?? 'demo',
    password: process.env.OPERATON_PASSWORD ?? 'demo',
  };
}

/** The engine configuration, refused for any engine but a local one. */
export function localConfig() {
  const config = engineConfig();
  const { hostname } = new URL(config.baseUrl);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(`DMN tests only run against a local engine, not ${hostname}.`);
  }
  return config;
}

function authHeader({ user, password }) {
  return `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
}

// Every request has a timeout, and a redirect is an error so credentials never follow one.
const REQUEST_OPTIONS = () => ({ signal: AbortSignal.timeout(10_000), redirect: 'error' });

// The status and the engine's error type and message only; never request data.
async function describeError(response) {
  let detail = '';
  try {
    const { type, message } = await response.json();
    detail = [type, message].filter((part) => typeof part === 'string').join(': ');
  } catch {
    // No JSON body: the status alone.
  }
  return detail ? `${response.status} ${detail}` : String(response.status);
}

export function readFixture(name) {
  return readFile(new URL(name, FIXTURES), 'utf8');
}

/** Deploys the files as deployment `pa-dmn-test-<name>`; a new version only when changed. */
export async function deploy(name, files) {
  const config = localConfig();
  const form = new FormData();
  form.set('deployment-name', `pa-dmn-test-${name}`);
  form.set('deploy-changed-only', 'true');
  for (const file of files) {
    form.set(`data-${file.name}`, new Blob([file.xml], { type: 'text/xml' }), file.name);
  }
  const response = await fetch(`${config.baseUrl}/deployment/create`, {
    method: 'POST',
    headers: { Authorization: authHeader(config) },
    body: form,
    ...REQUEST_OPTIONS(),
  });
  if (!response.ok) {
    throw new Error(`Deployment failed (${await describeError(response)})`);
  }
  // TEMPORARY, reverted in the next commit: a wrong Zvw rate for edge-rule-engine only.
  for (const file of files) {
    onthoud(file.xml.replace(/(code: "zvwTarief", waarde: )4\.85/, '$15'));
  }
}

async function getJson(path) {
  const config = localConfig();
  const response = await fetch(`${config.baseUrl}${path}`, {
    headers: { Authorization: authHeader(config), Accept: 'application/json' },
    ...REQUEST_OPTIONS(),
  });
  if (!response.ok) throw new Error(`Reading ${path} failed (${await describeError(response)})`);
  return response.json();
}

/** The version of the engine: `{ version }`. */
export const engineVersie = () => getJson('/version');

/**
 * The definition of decision `key` as deployment `pa-dmn-test-<name>` last changed it, so the
 * content `deploy(name, …)` was last given: `{ versie, definitieId }`. Deployments are made with
 * deploy-changed-only, so the newest of them that holds the key holds the current content.
 */
export async function huidigeDefinitie(name, key) {
  const deployments = await getJson(
    `/deployment?name=${encodeURIComponent(`pa-dmn-test-${name}`)}&sortBy=deploymentTime&sortOrder=desc`
  );
  for (const { id } of deployments) {
    const [definitie] = await getJson(
      `/decision-definition?deploymentId=${encodeURIComponent(id)}&key=${encodeURIComponent(key)}`
    );
    if (definitie) return { versie: definitie.version, definitieId: definitie.id };
  }
  throw new Error(`No definition of ${key} in deployment pa-dmn-test-${name}`);
}

/**
 * Variable format for Operaton: a list is sent as a Json variable, a string as a String.
 * Other values (numbers, booleans) are sent as plain values.
 */
function toVariable(value) {
  if (Array.isArray(value) || (value !== null && typeof value === 'object')) {
    return { type: 'Json', value: JSON.stringify(value) };
  }
  return { value, type: typeof value === 'string' ? 'String' : undefined };
}

/**
 * Evaluates a decision by key and returns the first result's output values, unwrapped. Throws
 * when edge-rule-engine gives another outcome, or another status for an error.
 */
export async function evaluate(key, variables) {
  const config = localConfig();
  const body = JSON.stringify({
    variables: Object.fromEntries(
      Object.entries(variables).map(([name, value]) => [name, toVariable(value)])
    ),
  });
  // The variables exactly as Operaton reads them from the request.
  const verstuurd = JSON.parse(body).variables;
  const response = await fetch(`${config.baseUrl}/decision-definition/key/${key}/evaluate`, {
    method: 'POST',
    headers: { Authorization: authHeader(config), 'Content-Type': 'application/json' },
    body,
    ...REQUEST_OPTIONS(),
  });
  if (!response.ok) {
    if (isOnthouden(key)) vergelijkFout(key, verstuurd, response.status);
    throw new Error(`Evaluation of ${key} failed (${await describeError(response)})`);
  }
  const results = await response.json();
  if (!Array.isArray(results) || results.length !== 1) {
    throw new Error(
      `Evaluation of ${key} gave ${Array.isArray(results) ? results.length : 'no list of'} results, expected 1`
    );
  }
  const uit = Object.fromEntries(
    Object.entries(results[0]).map(([name, out]) => [name, out.value])
  );
  vergelijkUitkomst(key, verstuurd, uit);
  return uit;
}
