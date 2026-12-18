// Compares an outcome of Operaton with the one edge-rule-engine gives for the same model and the
// same input (design: docs/superpowers/specs/2026-12-18-engine-equivalence-design.md). Any
// difference throws, so it fails the test that asked for the evaluation. There is no tolerance:
// the DMN rounds, and both engines must round alike.
import { evaluateRest, parseDmn, RestError } from '@open-regels/edge-rule-engine';

/** Per decision key, the model as last deployed by this test file. */
const modellen = new Map();

/** Records the model for each of its decision keys; a later model replaces an earlier one. */
export function onthoud(xml) {
  const model = parseDmn(xml);
  for (const [, key] of xml.matchAll(/<decision\s[^>]*?\bid="([^"]+)"/g)) modellen.set(key, model);
}

/** Whether a model was recorded for the key. */
export const isOnthouden = (key) => modellen.has(key);

/** What edge-rule-engine answers: `{ uit }`, its outputs by name, or `{ status }` on an error. */
function edgeUitkomst(key, variables) {
  const model = modellen.get(key);
  if (!model) throw new Error(`Comparison: no model recorded for ${key}`);
  let resultaten;
  try {
    resultaten = evaluateRest(model, key, variables);
  } catch (error) {
    if (error instanceof RestError) return { status: error.status };
    throw error;
  }
  if (resultaten.length !== 1) {
    throw new Error(`${key}: Operaton 1 result, edge-rule-engine ${resultaten.length}`);
  }
  return {
    uit: Object.fromEntries(Object.entries(resultaten[0]).map(([naam, o]) => [naam, o.value])),
  };
}

const isObject = (waarde) => waarde !== null && typeof waarde === 'object';

/**
 * The first difference between two JSON values, `{ pad, operaton, edge }`, or null. The order of
 * fields does not count; a missing field is not a null one.
 */
export function eersteVerschil(a, b, pad = '') {
  if (a === b) return null;
  if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) {
    return { pad, operaton: a, edge: b };
  }
  for (const veld of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const veldPad = Array.isArray(a) ? `${pad}[${veld}]` : pad ? `${pad}.${veld}` : veld;
    if (Object.hasOwn(a, veld) !== Object.hasOwn(b, veld)) {
      return { pad: veldPad, operaton: a[veld], edge: b[veld] };
    }
    const verschil = eersteVerschil(a[veld], b[veld], veldPad);
    if (verschil) return verschil;
  }
  return null;
}

const toon = (waarde) => (waarde === undefined ? 'nothing' : JSON.stringify(waarde));

/** Throws unless edge-rule-engine gives Operaton's outputs `uit` (by name) for this input. */
export function vergelijkUitkomst(key, variables, uit) {
  const edge = edgeUitkomst(key, variables);
  if (!edge.uit) throw new Error(`${key}: Operaton a result, edge-rule-engine ${edge.status}`);
  const verschil = eersteVerschil(uit, edge.uit);
  if (verschil) {
    throw new Error(
      `${verschil.pad}: Operaton ${toon(verschil.operaton)}, edge-rule-engine ${toon(verschil.edge)}`
    );
  }
}

/** Throws unless edge-rule-engine refuses this input with the same HTTP status as Operaton. */
export function vergelijkFout(key, variables, status) {
  const edge = edgeUitkomst(key, variables);
  if (edge.status !== status) {
    throw new Error(`${key}: Operaton ${status}, edge-rule-engine ${edge.status ?? 'a result'}`);
  }
}
