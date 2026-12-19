// One function per operation of api/openapi.yaml, named after its operationId. Each validates
// the answer with its schema and throws an ApiError when the API refuses. Loaders and actions
// call these; components never do.
import { apiGet, apiPost, apiPostZonderAntwoord, apiPut } from './client';
import {
  Bron,
  Inkomsten,
  LhkRij,
  Loonheffingskorting,
  type NieuweLijfrente,
  Prognose,
  Regelversies,
  Situatie,
} from './schemas';

/** The only tax year the API offers a forecast for. */
const BELASTINGJAAR = 2026;

export const getSituatie = (): Promise<Situatie> => apiGet('/situatie', Situatie);

export const listInkomsten = (): Promise<Inkomsten> => apiGet('/inkomsten', Inkomsten);

/**
 * The lijfrente form (screen 2b) as the citizen filled it in: every field a string, exactly as
 * typed, and an empty string for a field left empty or a choice not made. The API reads and checks
 * it (`NieuweLijfrente`) and answers 400 with a message per field (`fouten`), so the page converts
 * and checks nothing; a valid request is a `NieuweLijfrente`.
 */
export type LijfrenteInvoer = { [Veld in keyof NieuweLijfrente]: string };

/** Adds a self-declared lijfrente; the values are sent exactly as typed. */
export const addInkomsten = (body: LijfrenteInvoer): Promise<Bron> =>
  apiPost('/inkomsten', body, Bron);

export const bevestigInkomsten = (): Promise<void> =>
  apiPostZonderAntwoord('/inkomsten/bevestiging');

export const listLoonheffingskorting = (): Promise<Loonheffingskorting> =>
  apiGet('/loonheffingskorting', Loonheffingskorting);

/** One source's row (screen 3b), without the rule engine; 404 for an id the API does not know. */
export const getLoonheffingskorting = (bronId: string): Promise<LhkRij> =>
  apiGet(`/loonheffingskorting/${encodeURIComponent(bronId)}`, LhkRij);

/**
 * The citizen's answer for one source (screen 3b), as the form sent it: the API checks that it is
 * one of `LhkStatus` and refuses it otherwise (400), so the page checks nothing.
 */
export const setLoonheffingskorting = (bronId: string, status: string): Promise<LhkRij> =>
  apiPut(`/loonheffingskorting/${encodeURIComponent(bronId)}`, { status }, LhkRij);

/**
 * The forecast. `instantie` is the payer that keeps the loonheffingskorting in scenario B, and
 * `regelversie` the number of a published version of the rules; without it the current one.
 */
export const getPrognose = (
  keuze: { instantie?: string; regelversie?: string } = {}
): Promise<Prognose> => {
  const gekozen = Object.entries(keuze).filter(([, waarde]) => waarde !== undefined);
  const query = gekozen.length === 0 ? '' : `?${new URLSearchParams(gekozen).toString()}`;
  return apiGet(`/prognoses/${BELASTINGJAAR}${query}`, Prognose);
};

/** The published versions of the rules (screen 6c), the newest first. */
export const listRegelversies = (): Promise<Regelversies> => apiGet('/regelversies', Regelversies);
