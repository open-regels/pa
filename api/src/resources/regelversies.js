// Screen 6c: the published versions of the rules (GET /regelversies).
//
// Passes on what the publication says (regels/): no choice is made and no order is given here.
// The deployment on the engine stays inside the API.
import { errorName, json, ProblemError } from '../core/http.js';
import { PROBLEMEN } from '../mock/teksten.js';
import { OperatonError } from '../operaton/client.js';

export function createRegelversiesResource({ operaton }) {
  async function listRegelversies(_request, env) {
    try {
      const lijst = await operaton(env).regelversies.lijst();
      return json(200, {
        versies: lijst.map(({ nummer, huidig, gepubliceerdOp, wijziging, fictief }) => ({
          nummer,
          huidig,
          gepubliceerdOp,
          ...(wijziging === undefined ? {} : { wijziging }),
          fictief,
        })),
      });
    } catch (error) {
      if (!(error instanceof OperatonError)) throw error;
      console.warn('[pa-api] no list of the published versions:', errorName(error));
      const { title, burgerActie } = PROBLEMEN.berekeningNietBeschikbaar;
      throw new ProblemError(503, title, undefined, burgerActie);
    }
  }

  return { listRegelversies };
}
