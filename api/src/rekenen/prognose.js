// One forecast: the gathered data goes to the decision `pa_prognose_2026` as it is, and the
// decision's result comes back unchanged, with its trace. No rule is applied here and nothing
// is rounded: the DMN decides (CLAUDE.md, "The DMN decides, the API does not decide around it").
import { nu as nuInNederland } from '../core/tijd.js';
import { alsVariabelen, metInstantie, toInvoer } from '../operaton/invoer.js';
import { maakSpoor } from './spoor.js';

/**
 * @param {object} gegevens the gathered data (`verzamelGegevens`)
 * @param {{ instantie?: string, nummer?: string }} opties the citizen's choice of the scenario B
 *   instance, and the number of a published version of the rules; default the current one
 * @param {object} deps
 * @param {{ evaluatePrognose: Function }} deps.client an Operaton client
 *   (`createOperatonClient`): `evaluatePrognose(variables, { nummer }) → { uitkomst, regelversie }`
 * @param {object} deps.teksten the trace's texts (see api/src/rekenen/spoor.js)
 * @param {() => string} [deps.nu] the clock, for `berekendOp`
 * @returns {Promise<{ uitkomst: object, spoor: object }>}
 */
export async function berekenPrognose(gegevens, { instantie, nummer } = {}, deps) {
  const { client, teksten, nu = nuInNederland } = deps;
  const metKeuze = metInstantie(gegevens, { instantie });
  const invoer = toInvoer(metKeuze);
  const { uitkomst, regelversie } = await client.evaluatePrognose(alsVariabelen(invoer), {
    nummer,
  });
  const spoor = maakSpoor({
    gegevens: metKeuze,
    invoer,
    uitkomst,
    regelversie,
    berekendOp: nu(),
    teksten,
  });
  return { uitkomst, spoor };
}
