// The versions of the rules PA works with: where the list comes from, and how long it is kept.
//
// - A local engine uses the recorded list (opgenomen.js), and a public engine the publication.
//   There is no silent choice between the two: without an address a public engine has no list.
// - A published list is used for 5 minutes, so a new publication counts without a restart.
// - When it cannot be read, the last good list stays in use, up to 24 hours after it was read.
//   The next attempt comes after a minute: a server that does not answer must not hold up every
//   request. Without a list there is no forecast; PA never takes "the newest on the engine".
import { OPGENOMEN } from './opgenomen.js';
import { leesPublicatie, RegelversiesFout } from './publicatie.js';

const MINUUT = 60_000;
const VERS_MS = 5 * MINUUT;
const OPNIEUW_MS = MINUUT;
const BEWAARD_MS = 24 * 60 * MINUUT;

/**
 * @param {object} p
 * @param {object} p.env       the settings, for `REGELVERSIES_SPARQL_URL`
 * @param {boolean} p.lokaal   whether the engine is a local one
 * @param {typeof globalThis.fetch} [p.fetch]
 * @param {() => number} [p.klok]
 */
export function createRegelversies({ env, lokaal, fetch, klok = Date.now }) {
  let bewaard; // { versies, gelezen }
  let mislukt; // { fout, sinds }
  let bezig; // the read under way, shared by every call

  async function lees() {
    try {
      const versies = await leesPublicatie({ url: env.REGELVERSIES_SPARQL_URL, fetch });
      bewaard = { versies, gelezen: klok() };
      mislukt = undefined;
    } catch (fout) {
      if (!(fout instanceof RegelversiesFout)) throw fout;
      // The message names no address, query or answer (publicatie.js).
      console.warn('[pa-api] the published versions were not read:', fout.message);
      mislukt = { fout, sinds: klok() };
    } finally {
      bezig = undefined;
    }
  }

  async function lijst() {
    if (lokaal) return OPGENOMEN;
    if (bewaard && klok() - bewaard.gelezen < VERS_MS) return bewaard.versies;
    if (!mislukt || klok() - mislukt.sinds >= OPNIEUW_MS) await (bezig ??= lees());
    if (bewaard && klok() - bewaard.gelezen <= BEWAARD_MS) return bewaard.versies;
    throw mislukt.fout;
  }

  return {
    /** @returns {Promise<readonly import('./publicatie.js').Versie[]>} the newest number first */
    lijst,
    /** The version with this number, or the current one; `undefined` when there is none. */
    async versie(nummer) {
      const versies = await lijst();
      return versies.find((v) => (nummer === undefined ? v.huidig : v.nummer === nummer));
    },
  };
}
