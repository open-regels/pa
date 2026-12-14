import { createChallenge, solveChallenge } from 'altcha-lib/v1';
import { describe, expect, it } from 'vitest';

import { expectValidResponse } from '../../test/contract.js';
import { createHandler, routesFromContract } from '../core/router.js';
import { PROBLEMEN } from '../mock/teksten.js';
import { verifieerAltcha } from './feedback.js';
import { createHandlers } from './index.js';

const SLEUTEL = 'test-sleutel';

// The API's own request handling, registered through createHandlers as the hosts have it.
const handle = createHandler(routesFromContract(createHandlers()));
const uitdaging = (env) =>
  handle({ method: 'GET', path: '/api/v1/feedback/uitdaging', headers: {}, query: {} }, env);

// A payload as the widget sends it: base64 of the solved challenge, as JSON.
async function opgelost(hmacKey) {
  const challenge = await createChallenge({
    hmacKey,
    maxNumber: 1000,
    expires: new Date(Date.now() + 60_000),
  });
  const solution = await solveChallenge(
    challenge.challenge,
    challenge.salt,
    challenge.algorithm,
    1000
  ).promise;
  return Buffer.from(
    JSON.stringify({
      algorithm: challenge.algorithm,
      challenge: challenge.challenge,
      number: solution.number,
      salt: challenge.salt,
      signature: challenge.signature,
    })
  ).toString('base64');
}

describe('GET /feedback/uitdaging', () => {
  it.each(['stable', undefined])('answers 404 when PA_OMGEVING is %j', async (omgeving) => {
    const response = await uitdaging({ PA_OMGEVING: omgeving, ALTCHA_HMAC_KEY: SLEUTEL });

    expectValidResponse('getFeedbackUitdaging', response);
    expect(response.status).toBe(404);
    expect(response.body.title).toBe(PROBLEMEN.nietGevonden.title);
  });

  it('answers 503 without ALTCHA_HMAC_KEY, so a forgotten key leaves the form closed', async () => {
    const response = await uitdaging({ PA_OMGEVING: 'lokaal' });

    expectValidResponse('getFeedbackUitdaging', response);
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      title: 'Feedback is nu niet beschikbaar',
      burgerActie: 'Probeer het later opnieuw.',
    });
    expect(response.body.detail).toBeUndefined();
  });

  it.each(['acc', 'lokaal'])(
    'returns a signed challenge that expires in ten minutes on %s',
    async (omgeving) => {
      const voor = Date.now();
      const response = await uitdaging({ PA_OMGEVING: omgeving, ALTCHA_HMAC_KEY: SLEUTEL });

      expect(response.status).toBe(200);
      expectValidResponse('getFeedbackUitdaging', response);
      expect(response.body).toMatchObject({ algorithm: 'SHA-256', maxnumber: 100_000 });
      const expires = Number(new URLSearchParams(response.body.salt.split('?')[1]).get('expires'));
      expect(expires * 1000).toBeGreaterThanOrEqual(voor + 10 * 60_000 - 1000);
      expect(expires * 1000).toBeLessThanOrEqual(Date.now() + 10 * 60_000 + 1000);
    }
  );
});

describe('verifieerAltcha', () => {
  const env = { ALTCHA_HMAC_KEY: SLEUTEL };

  it('is false without a payload', async () => {
    expect(await verifieerAltcha(undefined, env)).toBe(false);
  });

  it('is false without a key', async () => {
    expect(await verifieerAltcha(await opgelost(SLEUTEL), {})).toBe(false);
  });

  it('is false for a challenge signed with another key', async () => {
    expect(await verifieerAltcha(await opgelost('andere-sleutel'), env)).toBe(false);
  });

  it('is false for a payload with an algorithm the library does not know', async () => {
    const payload = Buffer.from(
      JSON.stringify({ algorithm: 'MD5', challenge: 'x', number: 1, salt: 's', signature: 'y' })
    ).toString('base64');
    expect(await verifieerAltcha(payload, env)).toBe(false);
  });

  it('is true for a solved challenge', async () => {
    expect(await verifieerAltcha(await opgelost(SLEUTEL), env)).toBe(true);
  });
});
