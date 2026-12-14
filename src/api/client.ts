// The only place that talks to the network. It adds the language, the tab's sandbox session
// and the chosen scenario, gives up after 15 seconds (unless a call asks for longer), and
// turns every failure into an ApiError that carries what the citizen can do (burgerActie)
// and, for a refused form, a message per field (fouten). Every answer is validated before it
// is returned.
import type { z } from 'zod';

import { Probleem, type VeldFout } from './schemas';
import {
  ER_GING_IETS_MIS,
  GEEN_ANTWOORD,
  GEEN_VERBINDING,
  LATER_OPNIEUW,
  ONVERWACHT_ANTWOORD,
  VERBINDING_CONTROLEREN,
} from './teksten';

export const API_BASIS = '/api/v1';

/** Where the shell keeps the chosen scenario. Holds a scenario name only. */
export const SCENARIO_SLEUTEL = 'pa-scenario';
// The same default as the API.
export const STANDAARD_SCENARIO = 'bram';

const TIMEOUT_MS = 15_000;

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
 * What to tell the citizen about a failure: an ApiError's own title and burgerActie, or the
 * general texts for anything else. Never the error's message, which may be technical.
 */
export function voorDeBurger(fout: unknown): { titel: string; burgerActie: string } {
  return fout instanceof ApiError
    ? { titel: fout.title, burgerActie: fout.burgerActie }
    : { titel: ER_GING_IETS_MIS, burgerActie: LATER_OPNIEUW };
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
 * Keeps the scenario chosen in the shell's switch, for gekozenScenario. If storage is blocked,
 * the scenario stays the default.
 */
export function kiesScenario(scenario: string): void {
  try {
    globalThis.sessionStorage?.setItem(SCENARIO_SLEUTEL, scenario);
  } catch {
    // Blocked storage: nothing to keep it in.
  }
}

// A random version 4 UUID. crypto.randomUUID exists only in a secure context, so over plain HTTP
// on a LAN address (a phone against the dev server) the id is made from getRandomValues, which
// exists everywhere.
function willekeurigeUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = Array.from(b, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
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
  return bewaarSessie(sessieInGeheugen ?? willekeurigeUuid());
}

/** "Opnieuw beginnen": a new session, so the sandbox is back as delivered. */
export const nieuweSessie = (): string => bewaarSessie(willekeurigeUuid());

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
async function stuur(methode: Methode, pad: string, body?: unknown, timeoutMs = TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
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
      ? new ApiError({ status: 504, title: GEEN_ANTWOORD, burgerActie: LATER_OPNIEUW })
      : new ApiError({ status: 0, title: GEEN_VERBINDING, burgerActie: VERBINDING_CONTROLEREN });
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
      : { status: response.status, title: ER_GING_IETS_MIS, burgerActie: LATER_OPNIEUW }
  );
}

async function verzoek<T>(
  methode: Methode,
  pad: string,
  schema: z.ZodType<T>,
  body?: unknown,
  timeoutMs?: number
): Promise<T> {
  const response = await stuur(methode, pad, body, timeoutMs);
  if (!response.ok) throw await fout(response);
  const parsed = schema.safeParse(await leesJson(response));
  if (!parsed.success) {
    throw new ApiError({
      status: response.status,
      title: ONVERWACHT_ANTWOORD,
      burgerActie: LATER_OPNIEUW,
    });
  }
  return parsed.data;
}

export const apiGet = <T>(pad: string, schema: z.ZodType<T>): Promise<T> =>
  verzoek('GET', pad, schema);

/** A POST; `timeoutMs` overrides the usual 15 seconds for a request the API needs longer for. */
export const apiPost = <T>(
  pad: string,
  body: unknown,
  schema: z.ZodType<T>,
  timeoutMs?: number
): Promise<T> => verzoek('POST', pad, schema, body, timeoutMs);

export const apiPut = <T>(pad: string, body: unknown, schema: z.ZodType<T>): Promise<T> =>
  verzoek('PUT', pad, schema, body);

/** A POST without a body whose answer has none either (204 No Content). */
export async function apiPostZonderAntwoord(pad: string): Promise<void> {
  const response = await stuur('POST', pad);
  if (!response.ok) throw await fout(response);
}
