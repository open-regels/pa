import { afterEach, describe, expect, it, vi } from 'vitest';

import { feedbackAan } from './feedbackInfo';

describe('feedbackAan', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is on only for the exact value "aan"', () => {
    vi.stubEnv('VITE_FEEDBACK', 'aan');
    expect(feedbackAan()).toBe(true);
  });

  it.each(['', 'uit', 'AAN'])('is off for %j', (value) => {
    vi.stubEnv('VITE_FEEDBACK', value);
    expect(feedbackAan()).toBe(false);
  });

  it('is off when unset', () => {
    vi.stubEnv('VITE_FEEDBACK', undefined);
    expect(feedbackAan()).toBe(false);
  });
});
