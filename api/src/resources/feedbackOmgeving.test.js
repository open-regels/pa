import { describe, expect, it } from 'vitest';

import { ProblemError } from '../core/http.js';
import { PROBLEMEN } from '../mock/teksten.js';
import { feedbackOmgeving } from './feedbackOmgeving.js';

describe('feedbackOmgeving', () => {
  it.each(['acc', 'lokaal'])('returns %s', (omgeving) => {
    expect(feedbackOmgeving({ PA_OMGEVING: omgeving })).toBe(omgeving);
  });

  it.each(['stable', '', undefined, 'ACC'])('answers 404 for %j', (omgeving) => {
    let fout;
    try {
      feedbackOmgeving({ PA_OMGEVING: omgeving });
    } catch (error) {
      fout = error;
    }
    expect(fout).toBeInstanceOf(ProblemError);
    expect(fout.status).toBe(404);
    expect(fout.title).toBe(PROBLEMEN.nietGevonden.title);
    expect(fout.burgerActie).toBe(PROBLEMEN.nietGevonden.burgerActie);
  });
});
