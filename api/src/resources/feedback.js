// Feedback from the test band (acc only). This file starts with the spam protection: an
// ALTCHA challenge the browser solves before it may send feedback, and the check of the
// solution. Without ALTCHA_HMAC_KEY the form stays closed (503), never open.
import { createChallenge, verifySolution } from 'altcha-lib/v1';

import { json, ProblemError } from '../core/http.js';
import { PROBLEMEN } from '../mock/teksten.js';
import { feedbackOmgeving } from './feedbackOmgeving.js';

const MAX_NUMBER = 100_000;
const GELDIG_MS = 10 * 60_000;

/** The 503 when a setting the form needs is missing: the form fails closed. */
export const nietBeschikbaar = () => {
  const { title, burgerActie } = PROBLEMEN.feedbackNietBeschikbaar;
  return new ProblemError(503, title, undefined, burgerActie);
};

/**
 * The feedback handlers, by contract operationId; `createHandlers` spreads them in. They hold no
 * state: the settings come from `env` on every request.
 */
export function createFeedbackResource() {
  return {
    /** GET /feedback/uitdaging: a signed ALTCHA challenge (protocol v1), valid for ten minutes. */
    async getFeedbackUitdaging(request, env) {
      feedbackOmgeving(env);
      const hmacKey = env?.ALTCHA_HMAC_KEY;
      if (!hmacKey) throw nietBeschikbaar();
      const uitdaging = await createChallenge({
        hmacKey,
        maxNumber: MAX_NUMBER,
        expires: new Date(Date.now() + GELDIG_MS),
      });
      return json(200, uitdaging);
    },
  };
}

/**
 * Whether `payload` is a solved, unexpired challenge signed with this environment's key.
 * False when the key or the payload is missing, and for a payload the library cannot check
 * (it throws on an unknown algorithm): a forged payload is a refusal, not a 500.
 */
export async function verifieerAltcha(payload, env) {
  const hmacKey = env?.ALTCHA_HMAC_KEY;
  if (!hmacKey || !payload) return false;
  try {
    return await verifySolution(payload, hmacKey, true);
  } catch {
    return false;
  }
}
