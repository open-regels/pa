// The recorded list of versions, for a local engine only (localhost: development and CI), where
// there is no publication to follow. It names no deployment: the client finds the decision on
// the engine by its version tag. Keep it equal to the list in the newest publication in
// `publications/` (api/test/publicaties.test.js).

/** @type {readonly import('./publicatie.js').Versie[]} */
export const OPGENOMEN = Object.freeze([
  Object.freeze({
    nummer: '2026.2',
    huidig: true,
    gepubliceerdOp: '2026-12-19',
    wijziging: 'De regels voor 2026, zonder de bedachte vrijstelling uit voorbeeld 2026.1.',
    fictief: false,
  }),
  Object.freeze({
    nummer: '2026.1',
    huidig: false,
    gepubliceerdOp: '2026-12-19',
    wijziging: 'Over de eerste € 10.000 inkomen betaalt u geen bijdrage Zvw.',
    fictief: true,
  }),
]);
