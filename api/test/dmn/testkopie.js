// A test copy of the PA model with the parameter set confirmed (plan Task 18). Parameter set
// 2026.1 is not confirmed by the fiscal team (D5), so the model never gives BEREKEND; this copy
// makes that path testable without changing the model the API evaluates.
//
// The copy renames every decision id (Operaton's decision key) and every reference to one with
// the suffix `_test`, so it deploys beside the model without becoming a version of it, and sets
// only the confirmation literal in `parameters_2026` (`bevestigd: false`) to true. Decision names and their
// variables stay, so every FEEL expression reads the same. The copy is deployed to the local
// test engine only; it is never a file in `dmn/`.

export const TEST_SUFFIX = '_test';

// Any spelling of a `bevestigd` literal in a FEEL context: `bevestigd: false`, `bevestigd:true`, …
const BEVESTIGD = /\bbevestigd\s*:\s*(true|false)\b/g;

/**
 * @param {string} xml the model, `dmn/pa_prognose_2026.dmn`
 * @returns {string} the test copy
 */
export function testkopie(xml) {
  const literals = [...xml.matchAll(BEVESTIGD)];
  if (literals.length !== 1) {
    throw new Error(`The model must contain exactly one bevestigd literal, not ${literals.length}`);
  }
  const [literal] = literals;
  if (literal[1] !== 'false') throw new Error("The model's bevestigd literal is not false");
  const ids = [...xml.matchAll(/<decision id="([^"]+)"/g)].map(([, id]) => id);
  let kopie =
    xml.slice(0, literal.index) +
    literal[0].replace(/false$/, 'true') +
    xml.slice(literal.index + literal[0].length);
  for (const id of ids) {
    kopie = kopie
      .replaceAll(`<decision id="${id}"`, `<decision id="${id}${TEST_SUFFIX}"`)
      .replaceAll(`href="#${id}"`, `href="#${id}${TEST_SUFFIX}"`);
  }
  return kopie;
}
