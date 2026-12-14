// The feedback form exists on acceptance (and locally) only. On any other environment, and
// when PA_OMGEVING is unset, the API answers with the 404 of a missing income source, so the
// stable release cannot be told apart from a route that is not there.
import { ProblemError } from '../core/http.js';
import { PROBLEMEN } from '../mock/teksten.js';

const OMGEVINGEN = ['acc', 'lokaal'];

/** The environment name (`acc` or `lokaal`), or a 404 when feedback is off. */
export function feedbackOmgeving(env) {
  const omgeving = env?.PA_OMGEVING;
  if (!OMGEVINGEN.includes(omgeving)) {
    const { title, burgerActie } = PROBLEMEN.nietGevonden;
    throw new ProblemError(404, title, undefined, burgerActie);
  }
  return omgeving;
}
