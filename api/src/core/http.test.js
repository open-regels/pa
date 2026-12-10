import { describe, expect, it } from 'vitest';

import { API_VERSION, contract } from './contract.js';
import { errorName, getHeader, json, problem, ProblemError, standardHeaders } from './http.js';

describe('contract', () => {
  it('takes the API version from the contract', () => {
    expect(API_VERSION).toBe(contract.info.version);
  });
});

describe('standardHeaders', () => {
  it('carries the language and the version', () => {
    expect(standardHeaders()).toEqual({ 'Content-Language': 'nl', 'API-Version': API_VERSION });
  });
});

describe('json', () => {
  it('adds the standard headers and lets a caller add more', () => {
    const response = json(200, { a: 1 }, { 'access-control-allow-origin': '*' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ a: 1 });
    expect(response.headers).toMatchObject({
      'Content-Type': 'application/json',
      'Content-Language': 'nl',
      'API-Version': API_VERSION,
      'access-control-allow-origin': '*',
    });
  });
});

describe('problem', () => {
  it('builds an RFC 9457 problem with burgerActie', () => {
    const response = problem(404, 'Niet gevonden', undefined, 'Ga terug.');

    expect(response.headers['Content-Type']).toBe('application/problem+json');
    expect(response.headers['Content-Language']).toBe('nl');
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Niet gevonden',
      status: 404,
      burgerActie: 'Ga terug.',
    });
  });

  it('adds detail and fouten only when given', () => {
    const fouten = [{ veld: 'brutoJaar', melding: 'Vul het bruto bedrag in.' }];
    const response = problem(400, 'Controleer uw invoer', 'Er mist iets.', 'Pas aan.', fouten);

    expect(response.body.detail).toBe('Er mist iets.');
    expect(response.body.fouten).toEqual(fouten);
    expect(problem(400, 't', 'd', 'a').body).not.toHaveProperty('fouten');
    expect(problem(400, 't', 'd', 'a', []).body).not.toHaveProperty('fouten');
  });
});

describe('ProblemError', () => {
  it('turns into its problem response, with fouten', () => {
    const fouten = [{ veld: 'a', melding: 'm' }];
    const response = new ProblemError(400, 'Titel', undefined, 'Actie', fouten).toResponse();

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ title: 'Titel', burgerActie: 'Actie', fouten });
  });
});

describe('getHeader', () => {
  it('reads plain objects and Headers case-insensitively', () => {
    expect(getHeader({ 'Accept-Language': 'nl' }, 'accept-language')).toBe('nl');
    expect(getHeader(new Headers({ 'X-A': 'b' }), 'x-a')).toBe('b');
    expect(getHeader(undefined, 'x')).toBeUndefined();
    expect(getHeader({}, 'x')).toBeUndefined();
  });
});

describe('errorName', () => {
  it('returns the name, never the message', () => {
    expect(errorName(new TypeError('secret'))).toBe('TypeError');
    expect(errorName('secret')).toBe('string');
  });
});
