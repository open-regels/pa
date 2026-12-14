import { createChallenge, solveChallenge } from 'altcha-lib/v1';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { expectValidResponse } from '../../test/contract.js';
import { createHandler, routesFromContract } from '../core/router.js';
import { PROBLEMEN } from '../mock/teksten.js';
import {
  feedbackSleutelsForTests,
  gebruikteOplossingenForTests,
  issueTekst,
  issueTitel,
  resetFeedbackForTests,
  setFeedbackDeadlineForTests,
  verifieerAltcha,
} from './feedback.js';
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

// POST /feedback (Task 3). GitLab is never called for real: `fetch` is stubbed per test.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

const NAAM = 'Testpersoon Jansen';
const EMAIL = 'tester@voorbeeld.example';
const BESCHRIJVING = 'De knop Volgende doet niets op de pagina Inkomsten.';

const CONTEXT = {
  pagina: '/nl/inkomsten',
  scenario: 'bram',
  build: 'acc 2026.12.0 (01dfa4b)',
  site: 'acc.pa.open-regels.nl',
  browser: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/140.0',
};

const ENV = {
  PA_OMGEVING: 'acc',
  ALTCHA_HMAC_KEY: SLEUTEL,
  GITLAB_TOKEN: 'glpat-test',
  GITLAB_PROJECT_PATH: 'showcases/pa',
};

const schermafbeelding = (bytes = PNG, mediatype = 'image/png', bestandsnaam = 'scherm.png') => ({
  bestandsnaam,
  mediatype,
  inhoud: bytes.toString('base64'),
});

const melding = (altcha, extra = {}) => ({
  beschrijving: BESCHRIJVING,
  context: CONTEXT,
  altcha,
  ...extra,
});

const verstuur = (body, { env = ENV, ip = '203.0.113.7' } = {}) =>
  handle(
    {
      method: 'POST',
      path: '/api/v1/feedback',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `${ip}, 10.0.0.1` },
      query: {},
      body: typeof body === 'string' ? body : JSON.stringify(body),
    },
    env
  );

// GitLab as the API sees it: uploads answer with markdown, the issue with iid 12.
function gitlab({ uploadFout } = {}) {
  let uploads = 0;
  return vi.fn(async (url) => {
    if (String(url).endsWith('/uploads')) {
      uploads += 1;
      const fout = uploadFout?.(uploads);
      if (fout === 'reject') throw new TypeError('fetch failed');
      if (fout) return new Response('{"message":"500 Internal Server Error"}', { status: fout });
      return Response.json(
        { markdown: `![scherm-${uploads}.png](/uploads/abc${uploads}/scherm-${uploads}.png)` },
        { status: 201 }
      );
    }
    return Response.json({ iid: 12, web_url: 'https://git.open-regels.nl/x' }, { status: 201 });
  });
}

describe('POST /feedback', () => {
  let altcha;
  let fetchMock;

  beforeEach(async () => {
    resetFeedbackForTests();
    setFeedbackDeadlineForTests();
    fetchMock = gitlab();
    vi.stubGlobal('fetch', fetchMock);
    altcha ??= await opgelost(SLEUTEL);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each(['stable', undefined])('answers 404 when PA_OMGEVING is %j', async (omgeving) => {
    const response = await verstuur(melding(altcha), { env: { ...ENV, PA_OMGEVING: omgeving } });

    expectValidResponse('createFeedback', response);
    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 413 for a body over 12 000 000 characters, before parsing', async () => {
    const response = await verstuur('x'.repeat(12_000_001));

    expectValidResponse('createFeedback', response);
    expect(response.status).toBe(413);
    expect(response.body.burgerActie).toBe('Verklein of verwijder een schermafbeelding.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const ongeldig = (aanpassing) => (altchaPayload) => aanpassing(melding(altchaPayload));
  const zonder = (veld) => (m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== veld));

  it.each([
    ['null', () => 'null'],
    ['an array', () => '[]'],
    ['a non-JSON body', () => '{"beschrijving":'],
    ['a missing beschrijving', ongeldig(zonder('beschrijving'))],
    ['an empty beschrijving', ongeldig((m) => ({ ...m, beschrijving: '' }))],
    ['a beschrijving of only whitespace', ongeldig((m) => ({ ...m, beschrijving: ' \n\t ' }))],
    [
      'a beschrijving over 5000 characters',
      ongeldig((m) => ({ ...m, beschrijving: 'a'.repeat(5001) })),
    ],
    ['a missing context', ongeldig(zonder('context'))],
    [
      'a context without browser',
      ongeldig((m) => ({ ...m, context: { ...CONTEXT, browser: undefined } })),
    ],
    [
      'a context value over 300 characters',
      ongeldig((m) => ({ ...m, context: { ...CONTEXT, pagina: 'p'.repeat(301) } })),
    ],
    [
      '6 screenshots',
      ongeldig((m) => ({ ...m, schermafbeeldingen: Array(6).fill(schermafbeelding()) })),
    ],
    [
      'mediatype image/gif',
      ongeldig((m) => ({ ...m, schermafbeeldingen: [schermafbeelding(PNG, 'image/gif')] })),
    ],
    [
      'inhoud that is not base64',
      ongeldig((m) => ({
        ...m,
        schermafbeeldingen: [{ ...schermafbeelding(), inhoud: 'geen base64!' }],
      })),
    ],
    [
      'inhoud that is not an image',
      ongeldig((m) => ({
        ...m,
        schermafbeeldingen: [schermafbeelding(Buffer.from('GIF89a-plaatje'))],
      })),
    ],
    [
      'JPEG bytes labelled as PNG',
      ongeldig((m) => ({ ...m, schermafbeeldingen: [schermafbeelding(JPEG, 'image/png')] })),
    ],
    [
      'PNG bytes labelled as JPEG',
      ongeldig((m) => ({ ...m, schermafbeeldingen: [schermafbeelding(PNG, 'image/jpeg')] })),
    ],
    [
      'empty inhoud',
      ongeldig((m) => ({ ...m, schermafbeeldingen: [{ ...schermafbeelding(), inhoud: '' }] })),
    ],
    ['email geen-adres', ongeldig((m) => ({ ...m, email: 'geen-adres' }))],
    [
      'an email over 200 characters',
      ongeldig((m) => ({ ...m, email: `${'e'.repeat(64)}@${'d'.repeat(63)}.${'v'.repeat(72)}` })),
    ],
    [
      'a bestandsnaam over 200 characters',
      ongeldig((m) => ({
        ...m,
        schermafbeeldingen: [schermafbeelding(PNG, 'image/png', `${'b'.repeat(197)}.png`)],
      })),
    ],
    [
      'inhoud over 2 800 000 characters',
      ongeldig((m) => ({
        ...m,
        schermafbeeldingen: [schermafbeelding(Buffer.alloc(2_100_003, PNG))],
      })),
    ],
    ['a naam over 100 characters', ongeldig((m) => ({ ...m, naam: 'n'.repeat(101) }))],
    ['a naam that is not a string', ongeldig((m) => ({ ...m, naam: 42 }))],
  ])('answers 400 for %s, and never calls GitLab', async (_, maak) => {
    const response = await verstuur(maak(altcha));

    expectValidResponse('createFeedback', response);
    expect(response.status).toBe(400);
    expect(response.body.burgerActie).toBe('Controleer wat u heeft ingevuld.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 429 when the ALTCHA solution does not verify', async () => {
    const response = await verstuur(melding(await opgelost('andere-sleutel')));

    expectValidResponse('createFeedback', response);
    expect(response.status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 429 without an ALTCHA solution', async () => {
    const response = await verstuur(melding(undefined));

    expectValidResponse('createFeedback', response);
    expect(response.status).toBe(429);
  });

  it('answers 503 when GITLAB_TOKEN is set but ALTCHA_HMAC_KEY is not: it fails closed', async () => {
    const response = await verstuur(melding(altcha), {
      env: { ...ENV, ALTCHA_HMAC_KEY: undefined },
    });

    expectValidResponse('createFeedback', response);
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['GITLAB_TOKEN', 'GITLAB_PROJECT_PATH'])('answers 503 without %s', async (naam) => {
    const response = await verstuur(melding(altcha), { env: { ...ENV, [naam]: undefined } });

    expectValidResponse('createFeedback', response);
    expect(response.status).toBe(503);
    expect(response.body.burgerActie).toBe('Probeer het later opnieuw.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uploads two screenshots, then creates the issue, and answers 201 with its number', async () => {
    const response = await verstuur(
      melding(altcha, {
        email: EMAIL,
        schermafbeeldingen: [schermafbeelding(), schermafbeelding(JPEG, 'image/jpeg', 'foto.jpg')],
      })
    );

    expectValidResponse('createFeedback', response);
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ nummer: 12 });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [eerste, tweede, issue] = fetchMock.mock.calls;
    for (const [url, init] of [eerste, tweede]) {
      expect(url).toBe('https://git.open-regels.nl/api/v4/projects/showcases%2Fpa/uploads');
      expect(init.method).toBe('POST');
      expect(init.headers['PRIVATE-TOKEN']).toBe('glpat-test');
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }
    const bestand = tweede[1].body.get('file');
    expect(bestand.type).toBe('image/jpeg');
    expect(bestand.name).toBe('foto.jpg');
    expect(Buffer.from(await bestand.arrayBuffer())).toEqual(JPEG);

    expect(issue[0]).toBe('https://git.open-regels.nl/api/v4/projects/showcases%2Fpa/issues');
    expect(issue[1].headers['PRIVATE-TOKEN']).toBe('glpat-test');
    const verzonden = JSON.parse(issue[1].body);
    expect(verzonden.labels).toBe('Feedback,acc');
    expect(verzonden.title).toBe(`[Feedback] ${BESCHRIJVING.slice(0, 60)}`);
    expect(verzonden.description).toContain('![scherm-1.png](/uploads/abc1/scherm-1.png)');
    expect(verzonden.description).toContain('![scherm-2.png](/uploads/abc2/scherm-2.png)');
    expect(verzonden.description).toContain('Naam | —');
    // Every @ is followed by a zero-width space, so GitLab mentions no one.
    expect(verzonden.description).toContain(EMAIL.replace('@', '@\u200B'));
    expect(verzonden.description).not.toMatch(/@\w/);
    expect(verzonden.description).toContain(BESCHRIJVING);
    for (const waarde of Object.values(CONTEXT)) expect(verzonden.description).toContain(waarde);
    expect(verzonden.description).toMatch(/Datum \| \d{2}-\d{2}-\d{4} \|/);
    expect(verzonden.description).toContain('Omgeving | acc |');
  });

  it('creates an issue without screenshots, with only the issue call', async () => {
    const response = await verstuur(melding(altcha, { naam: NAAM }));

    expect(response.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/issues$/);
  });

  it('uses GITLAB_BASE_URL when it is set', async () => {
    await verstuur(melding(altcha), {
      env: { ...ENV, GITLAB_BASE_URL: 'https://gitlab.example/' },
    });

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://gitlab.example/api/v4/projects/showcases%2Fpa/issues'
    );
  });

  it.each([
    ['the second upload answers 500', (n) => (n === 2 ? 500 : undefined), '500'],
    ['an upload is rejected', () => 'reject', 'TypeError'],
  ])(
    'answers 503 when %s, never creates the issue and logs no personal data',
    async (_, fout, gelogd) => {
      fetchMock = gitlab({ uploadFout: fout });
      vi.stubGlobal('fetch', fetchMock);
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});

      const response = await verstuur(
        melding(altcha, {
          naam: NAAM,
          email: EMAIL,
          schermafbeeldingen: [schermafbeelding(), schermafbeelding()],
        })
      );

      expectValidResponse('createFeedback', response);
      expect(response.status).toBe(503);
      expect(response.body.burgerActie).toBe('Probeer het later opnieuw.');
      expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/issues'))).toBe(false);
      expect(log).toHaveBeenCalled();
      const regels = JSON.stringify(log.mock.calls);
      expect(regels).toContain(gelogd);
      for (const persoonlijk of [NAAM, EMAIL, BESCHRIJVING, '203.0.113.7']) {
        expect(regels).not.toContain(persoonlijk);
      }
    }
  );

  it('answers 503 when the issue call fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 403 }))
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await verstuur(melding(altcha));

    expectValidResponse('createFeedback', response);
    expect(response.status).toBe(503);
  });

  it('answers 503 when GitLab is still busy at the overall deadline, and creates no issue', async () => {
    setFeedbackDeadlineForTests(50);
    // GitLab that never answers: each call ends only when its signal aborts.
    fetchMock = vi.fn(
      (url, init) =>
        new Promise((_, reject) => {
          init.signal.addEventListener('abort', () => reject(init.signal.reason));
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await verstuur(melding(altcha, { schermafbeeldingen: [schermafbeelding()] }));

    expectValidResponse('createFeedback', response);
    expect(response.status).toBe(503);
    expect(response.body.burgerActie).toBe('Probeer het later opnieuw.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/uploads$/);
    expect(JSON.stringify(log.mock.calls)).toContain('TimeoutError');
  });

  it('answers 429 to the 11th request from one address within 15 minutes', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-05T10:00:00Z'), toFake: ['Date'] });

    // A fresh solution each time: a solution is accepted once.
    for (let i = 0; i < 10; i += 1) {
      expect((await verstuur(melding(await opgelost(SLEUTEL)))).status).toBe(201);
    }
    const elfde = await verstuur(melding(await opgelost(SLEUTEL)));
    expectValidResponse('createFeedback', elfde);
    expect(elfde.status).toBe(429);
    expect(elfde.body.title).toBe(PROBLEMEN.feedbackTeVaak.title);

    const ander = { ip: '198.51.100.4' };
    expect((await verstuur(melding(await opgelost(SLEUTEL)), ander)).status).toBe(201);

    // Keys are hashes, never the address itself.
    const sleutels = feedbackSleutelsForTests();
    expect(sleutels).toHaveLength(2);
    for (const sleutel of sleutels) {
      expect(sleutel).toMatch(/^[0-9a-f]{64}$/);
      expect(sleutel).not.toContain('203.0.113.7');
    }

    vi.setSystemTime(new Date('2026-12-05T10:15:01Z'));
    expect((await verstuur(melding(await opgelost(SLEUTEL)))).status).toBe(201);
  });

  it('accepts a solved ALTCHA payload once: the second use is a 429, without a GitLab call', async () => {
    const payload = await opgelost(SLEUTEL);

    expect((await verstuur(melding(payload))).status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const tweede = await verstuur(melding(payload), { ip: '198.51.100.4' });
    expectValidResponse('createFeedback', tweede);
    expect(tweede.status).toBe(429);
    expect(tweede.body).toMatchObject({
      title: PROBLEMEN.feedbackNietGecontroleerd.title,
      burgerActie: PROBLEMEN.feedbackNietGecontroleerd.burgerActie,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('spends the solution even when GitLab fails, so a retry needs a fresh check', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 500 }))
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const payload = await opgelost(SLEUTEL);

    expect((await verstuur(melding(payload))).status).toBe(503);
    expect((await verstuur(melding(payload))).status).toBe(429);
  });

  it('forgets a used solution once it has expired', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-05T10:00:00Z'), toFake: ['Date'] });
    expect((await verstuur(melding(await opgelost(SLEUTEL)))).status).toBe(201);
    expect(gebruikteOplossingenForTests()).toBe(1);

    vi.setSystemTime(new Date('2026-12-05T10:10:01Z'));
    expect((await verstuur(melding(await opgelost(SLEUTEL)))).status).toBe(201);
    expect(gebruikteOplossingenForTests()).toBe(1);
  });
});

describe('issueTitel', () => {
  it('is one line of at most 60 characters of the description after [Feedback] ', () => {
    const titel = issueTitel(`Regel 1\nRegel 2 ${'x'.repeat(100)}`);

    expect(titel).not.toMatch(/[\r\n]/);
    expect(titel.startsWith('[Feedback] Regel 1 Regel 2 ')).toBe(true);
    expect(titel.length).toBeLessThanOrEqual('[Feedback] '.length + 60);
  });

  it('does not cut a character in half', () => {
    const titel = issueTitel('😀'.repeat(70));

    expect(titel).toBe(`[Feedback] ${'😀'.repeat(60)}`);
  });
});

describe('issueTekst', () => {
  const tekst = (extra = {}, afbeeldingen = []) =>
    issueTekst(
      { beschrijving: BESCHRIJVING, context: CONTEXT, ...extra },
      'acc',
      '05-12-2026',
      afbeeldingen
    );

  it('escapes | and turns line breaks into spaces in table cells', () => {
    const body = tekst({ naam: 'A | B\nC', context: { ...CONTEXT, browser: 'X|Y\r\nZ' } });

    expect(body).toContain('| Naam | A \\| B C |');
    expect(body).toContain('| Browser | X\\|Y Z |');
  });

  it('neutralises GitLab quick actions and mentions in the description and the table', () => {
    const body = tekst({
      naam: 'Piet @piet',
      email: 'tester@voorbeeld.example',
      beschrijving:
        'Eerste regel\n/unlabel ~Feedback\n  /confidential\nhallo @all\nmail tester@voorbeeld.example',
      context: { ...CONTEXT, browser: '/assign @root' },
    });

    for (const regel of body.split('\n')) expect(regel).not.toMatch(/^\s*\//);
    // GitLab's user reference needs a name character right after the @; U+200B is none.
    expect(body).not.toMatch(/@(?!\u200B)/);
    expect(body).not.toMatch(/@\w/);
    expect(body).toContain('| Naam | Piet @\u200Bpiet |');
    expect(body).toContain('| E-mailadres | tester@\u200Bvoorbeeld.example |');
    expect(body).toContain('mail tester@\u200Bvoorbeeld.example');
    expect(body).toContain('\u200B/unlabel ~Feedback');
    expect(body).toContain('  \u200B/confidential');
    expect(body).toContain('hallo @\u200Ball');
    expect(body.replaceAll('\u200B', '')).toContain(
      '/unlabel ~Feedback\n  /confidential\nhallo @all\nmail tester@voorbeeld.example'
    );
  });

  it('shows — for an empty name and email', () => {
    const body = tekst();

    expect(body).toContain('| Naam | — |');
    expect(body).toContain('| E-mailadres | — |');
  });

  it('puts the description below the table as it is, then the screenshots', () => {
    const body = tekst({ beschrijving: '# Kop\n\nTekst | met streep' }, ['![a](/uploads/1/a.png)']);

    const tabelEinde = body.indexOf('| Browser |');
    const beschrijving = body.indexOf('# Kop\n\nTekst | met streep');
    expect(beschrijving).toBeGreaterThan(tabelEinde);
    expect(body.indexOf('![a](/uploads/1/a.png)')).toBeGreaterThan(beschrijving);
  });
});
