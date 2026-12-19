import { afterEach, describe, expect, it, vi } from 'vitest';

import { maakApi, onleesbareRegelversies } from '../../test/api.js';
import { examplesFor, expectValidResponse } from '../../test/contract.js';
import { createRegelversies } from '../regels/regelversies.js';

afterEach(() => vi.restoreAllMocks());

describe('GET /regelversies', () => {
  it('gives the published versions, as the contract example', async () => {
    const response = await maakApi().verzoek('GET', '/regelversies');

    expect(response.status).toBe(200);
    expectValidResponse('listRegelversies', response);
    expect(response.body).toEqual(examplesFor('listRegelversies', 200)['twee-versies']);
  });

  it('names no deployment of the engine', async () => {
    const versie = {
      nummer: '2026.2',
      huidig: true,
      gepubliceerdOp: '2026-12-19',
      fictief: false,
      deploymentId: '2ef1268e-fb99-11f1-938d-9ede454954c0',
    };
    const regelversies = {
      ...createRegelversies({ env: {}, lokaal: true }),
      lijst: async () => [versie],
    };

    const response = await maakApi({ regelversies }).verzoek('GET', '/regelversies');

    const { deploymentId, ...getoond } = versie;
    expect(response.body).toEqual({ versies: [getoond] });
    expect(JSON.stringify(response.body)).not.toContain(deploymentId);
  });

  it('answers 503 when they cannot be read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const response = await maakApi({ regelversies: onleesbareRegelversies() }).verzoek(
      'GET',
      '/regelversies'
    );

    expect(response.status).toBe(503);
    expectValidResponse('listRegelversies', response);
    expect(response.body).toEqual(examplesFor('listRegelversies', 503).publicatie);
    expect(warn).toHaveBeenCalledWith(expect.any(String), 'RegelversiesFout');
  });
});
