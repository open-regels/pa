// The only place that talks to the network. It adds the language, the tab's sandbox session
// and the chosen scenario, gives up after 15 seconds, and turns every failure into an ApiError
// that carries what the citizen can do (burgerActie) and, for a refused form, a message per
// field (fouten). Every answer is validated before it is returned.
import type { z } from 'zod';

import { Probleem, type VeldFout } from './schemas';

export const API_BASIS = '/api/v1';

/** Where the shell keeps the chosen scenario. Holds a scenario name only. */
export const SCENARIO_SLEUTEL = 'pa-scenario';
// The same default as the API.
export const STANDAARD_SCENARIO = 'bram';

const TIMEOUT_MS = 15_000;
const LATER_OPNIEUW = 'Probeer het later opnieuw.';
const VERBINDING = 'Controleer uw internetverbinding en probeer het opnieuw.';

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail?: string;
  readonly burgerActie: string;
  readonly fouten?: VeldFout[];

  constructor({ status, title, detail, burgerActie, fouten }: Omit<Probleem, 'type' | 'instance'>) {
    super(title);
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
    this.detail = detail;
    this.burgerActie = burgerActie;
    this.fouten = fouten;
  }
}

/**
 * The scenario chosen in the shell. Read when a request is made or in a loader; never while
 * rendering.
 */
export function gekozenScenario(): string {
  try {
    return globalThis.sessionStorage?.getItem(SCENARIO_SLEUTEL) ?? STANDAARD_SCENARIO;
  } catch {
    return STANDAARD_SCENARIO;
  }
}

/**
 * Where the sandbox session of this browser tab is kept (spec D9): a random UUID, no personal
 * data. The API keeps the tab's added lijfrente, confirmation and loonheffingskorting answers
 * per session, so tabs and visitors do not see each other's. If storage is blocked, the id
 * lives here for the life of the page.
 */
export const SESSIE_SLEUTEL = 'pa-sessie';
let sessieInGeheugen: string | undefined;

function bewaarSessie(id: string): string {
  sessieInGeheugen = id;
  try {
    globalThis.sessionStorage?.setItem(SESSIE_SLEUTEL, id);
  } catch {
    // Blocked storage: the id in memory is used for this page.
  }
  return id;
}

/** The session of this tab, created on the first request. Never read while rendering. */
export function huidigeSessie(): string {
  try {
    const opgeslagen = globalThis.sessionStorage?.getItem(SESSIE_SLEUTEL);
    if (opgeslagen) return opgeslagen;
  } catch {
    // Blocked storage: fall back to the id in memory.
  }
  return bewaarSessie(sessieInGeheugen ?? crypto.randomUUID());
}

/** "Opnieuw beginnen": a new session, so the sandbox is back as delivered. */
export const nieuweSessie = (): string => bewaarSessie(crypto.randomUUID());

type Methode = 'GET' | 'POST' | 'PUT';

async function leesJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

// One request to the API: the language, session and scenario headers, a time limit, and the
// same errors for every form of answer.
async function stuur(methode: Methode, pad: string, body?: unknown) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${API_BASIS}${pad}`, {
      method: methode,
      headers: {
        'Accept-Language': 'nl',
        'X-PA-Scenario': gekozenScenario(),
        'X-PA-Sessie': huidigeSessie(),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw controller.signal.aborted
      ? new ApiError({ status: 504, title: 'Geen antwoord', burgerActie: LATER_OPNIEUW })
      : new ApiError({ status: 0, title: 'Geen verbinding', burgerActie: VERBINDING });
  } finally {
    clearTimeout(timer);
  }
}

// A refused request as an ApiError, with the API's own advice when it sent a problem.
async function fout(response: Response): Promise<ApiError> {
  const probleem = Probleem.safeParse(await leesJson(response));
  return new ApiError(
    probleem.success
      ? probleem.data
      : { status: response.status, title: 'Er ging iets mis', burgerActie: LATER_OPNIEUW }
  );
}

async function verzoek<T>(
  methode: Methode,
  pad: string,
  schema: z.ZodType<T>,
  body?: unknown
): Promise<T> {
  const response = await stuur(methode, pad, body);
  if (!response.ok) throw await fout(response);
  const parsed = schema.safeParse(await leesJson(response));
  if (!parsed.success) {
    throw new ApiError({
      status: response.status,
      title: 'Onverwacht antwoord',
      burgerActie: LATER_OPNIEUW,
    });
  }
  return parsed.data;
}

export const apiGet = <T>(pad: string, schema: z.ZodType<T>): Promise<T> =>
  verzoek('GET', pad, schema);

export const apiPost = <T>(pad: string, body: unknown, schema: z.ZodType<T>): Promise<T> =>
  verzoek('POST', pad, schema, body);

export const apiPut = <T>(pad: string, body: unknown, schema: z.ZodType<T>): Promise<T> =>
  verzoek('PUT', pad, schema, body);

/** A POST without a body whose answer has none either (204 No Content). */
export async function apiPostZonderAntwoord(pad: string): Promise<void> {
  const response = await stuur('POST', pad);
  if (!response.ok) throw await fout(response);
}
