import { afterEach, describe, expect, it, vi } from 'vitest';

import { contractExample } from '../test/contractExamples';
import { altchaFetch } from './altcha';

const antwoord = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const UITDAGING = contractExample('getFeedbackUitdaging', 200);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('altchaFetch', () => {
  it('asks for Dutch, which the API requires, keeping the widget’s own options', async () => {
    const fetch = vi.fn(() => Promise.resolve(antwoord(200, UITDAGING)));
    vi.stubGlobal('fetch', fetch);

    await altchaFetch('/api/v1/feedback/uitdaging', { credentials: 'same-origin' });

    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/feedback/uitdaging');
    expect(init.credentials).toBe('same-origin');
    expect(new Headers(init.headers).get('Accept-Language')).toBe('nl');
  });

  it('passes on a challenge that matches the contract', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(antwoord(200, UITDAGING)))
    );

    const response = await altchaFetch('/api/v1/feedback/uitdaging');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(UITDAGING);
  });

  it('turns an answer that is not a challenge into an error the widget shows', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(antwoord(200, { algorithm: 'SHA-256' })))
    );

    const response = await altchaFetch('/api/v1/feedback/uitdaging');

    expect(response.ok).toBe(false);
  });

  it('passes on a refusal as it is, so the widget shows its error state', async () => {
    const probleem = {
      type: 'about:blank',
      title: 'Feedback is nu niet beschikbaar',
      status: 503,
      burgerActie: 'Probeer het later opnieuw.',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(antwoord(503, probleem)))
    );

    const response = await altchaFetch('/api/v1/feedback/uitdaging');

    expect(response.status).toBe(503);
  });
});
