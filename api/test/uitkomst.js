// Test helpers for the trace: DMN results in the shape of the entry decision (plan Task 17),
// and stand-in texts for the trace's hook. The results are the stored engine output of
// test/fixtures/uitkomst-*.json, one per scenario (made by api/test/dmn/replay.test.js with
// UPDATE_TRACES=1). The real texts come from api/src/mock/teksten.js (Tasks 11 and 12).
import { readFileSync } from 'node:fs';

/** The engine's result for a scenario (test/fixtures/uitkomst-<naam>.json), a fresh copy. */
export const fixtureUitkomst = (naam) =>
  JSON.parse(readFileSync(new URL(`./fixtures/uitkomst-${naam}.json`, import.meta.url), 'utf8'));

/**
 * Bram's result after the walkthrough (his lijfrente added, the list confirmed), as the
 * engine gave it: INDICATIEF, scenario A 10635.49. A fresh copy on every call.
 */
export const voorbeeldUitkomst = () => fixtureUitkomst('bram');

/** Stand-in texts for the trace: each names what it was asked for, so tests can see it. */
export const testTeksten = {
  gegeven: (gegeven) => `omschrijving ${gegeven}`,
  parameter: (code) => `naam ${code}`,
  regel: (regel) => ({
    omschrijving: `omschrijving ${regel}`,
    grondslag: `grondslag ${regel}`,
    uitkomstTekst: `uitkomst ${regel}`,
  }),
  reden: ({ code, bronId }) => `reden ${code}${bronId ? ` ${bronId}` : ''}`,
  // A coded value in words; none for a missing value.
  waarde: (gegeven, waarde, bronId) =>
    waarde === null
      ? undefined
      : ['waarde', gegeven, waarde, bronId].filter((deel) => deel !== undefined).join(' '),
};
