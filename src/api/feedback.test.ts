import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from './client';
import { FEEDBACK_UITDAGING_URL, stuurFeedback, type FeedbackMelding } from './feedback';

const antwoord = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const MELDING: FeedbackMelding = {
  beschrijving: 'De knop doet niets.',
  context: {
    pagina: '/inkomsten',
    scenario: 'bram',
    build: 'acc 2026.12.0',
    site: 'acc.pa.open-regels.nl',
    browser: 'Firefox',
  },
  altcha: 'payload',
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// A fetch that never answers, and rejects only when its request is aborted.
const antwoordtNooit = () =>
  vi.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError'))
        );
      })
  );

describe('stuurFeedback', () => {
  it('posts the report as JSON and returns the issue number', async () => {
    const fetch = vi.fn(() => Promise.resolve(antwoord(201, { nummer: 12 })));
    vi.stubGlobal('fetch', fetch);

    await expect(stuurFeedback(MELDING)).resolves.toEqual({ nummer: 12 });

    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/feedback');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(MELDING);
  });

  it('throws an ApiError with the burgerActie of the API on a 503', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          antwoord(503, {
            type: 'about:blank',
            title: 'Niet beschikbaar',
            status: 503,
            instance: '/feedback',
            burgerActie: 'Probeer het over een uur opnieuw.',
          })
        )
      )
    );

    const fout = await stuurFeedback(MELDING).catch((e: unknown) => e);
    expect(fout).toBeInstanceOf(ApiError);
    expect((fout as ApiError).status).toBe(503);
    expect((fout as ApiError).burgerActie).toBe('Probeer het over een uur opnieuw.');
  });

  // The API may take up to 40 seconds (uploads and the issue); the platform stops at 45.
  it('waits 45 seconds for an answer, not the usual 15', async () => {
    vi.useFakeTimers();
    const fetch = antwoordtNooit();
    vi.stubGlobal('fetch', fetch);

    let fout: unknown;
    const pending = stuurFeedback(MELDING).catch((e: unknown) => {
      fout = e;
    });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(fout).toBeUndefined();
    expect((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].signal?.aborted).toBe(
      false
    );

    await vi.advanceTimersByTimeAsync(30_000);
    await pending;
    expect(fout).toBeInstanceOf(ApiError);
    expect((fout as ApiError).title).toBe('Geen antwoord');
  });

  it('exports the challenge URL', () => {
    expect(FEEDBACK_UITDAGING_URL).toBe('/api/v1/feedback/uitdaging');
  });
});
