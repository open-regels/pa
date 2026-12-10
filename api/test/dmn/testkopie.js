// Test copies of the PA model, deployed to the local test engine only and never a file in `dmn/`.
//
// `hernoem` renames every decision id (Operaton's decision key), every reference to one and the
// id of the definitions (the decision requirements key) with a suffix, so a copy deploys beside
// the model without becoming a version of it. Decision names and their variables stay, so every
// FEEL expression reads the same and a result carries the same variable names.
//
// - `dmnTestkopie` (suffix `_dmntest`): the model unchanged, for every DMN test. The DMN tests
//   never deploy under the production key `pa_prognose_2026`: the local engine is shared with
//   the owner's dev server, which evaluates the latest version of that key (Part 4 final review,
//   I2).
// - `testkopie` (suffix `_test`): the model with the parameter set confirmed (plan Task 18).
//   Parameter set 2026.1 is not confirmed by the fiscal team (D5), so the model never gives
//   BEREKEND; this copy sets only the confirmation literal in `parameters_2026`
//   (`bevestigd: false`) to true, which makes that path testable.

export const TEST_SUFFIX = '_test';
export const DMN_TEST_SUFFIX = '_dmntest';

// Any spelling of a `bevestigd` literal in a FEEL context: `bevestigd: false`, `bevestigd:true`, …
const BEVESTIGD = /\bbevestigd\s*:\s*(true|false)\b/g;

/**
 * The model with every decision id, every reference to one and the definitions id suffixed.
 *
 * @param {string} xml the model, `dmn/pa_prognose_2026.dmn`
 * @param {string} suffix appended to each id, e.g. `_dmntest`
 * @returns {string} the renamed copy
 */
export function hernoem(xml, suffix) {
  const ids = [...xml.matchAll(/<decision id="([^"]+)"/g)].map(([, id]) => id);
  if (ids.length === 0) throw new Error('The model has no decisions to rename');
  let kopie = xml.replace(/<definitions ([^>]*?)\bid="([^"]+)"/, `<definitions $1id="$2${suffix}"`);
  for (const id of ids) {
    kopie = kopie
      .replaceAll(`<decision id="${id}"`, `<decision id="${id}${suffix}"`)
      .replaceAll(`href="#${id}"`, `href="#${id}${suffix}"`);
  }
  return kopie;
}

/**
 * The model unchanged, under the DMN tests' own decision keys (`<id>_dmntest`).
 *
 * @param {string} xml the model, `dmn/pa_prognose_2026.dmn`
 * @returns {string} the copy
 */
export const dmnTestkopie = (xml) => hernoem(xml, DMN_TEST_SUFFIX);

/**
 * The model with the parameter set confirmed, under its own decision keys (`<id>_test`).
 *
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
  const bevestigd =
    xml.slice(0, literal.index) +
    literal[0].replace(/false$/, 'true') +
    xml.slice(literal.index + literal[0].length);
  return hernoem(bevestigd, TEST_SUFFIX);
}
