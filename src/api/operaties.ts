// One function per operation of api/openapi.yaml, named after its operationId. Each validates
// the answer with its schema and throws an ApiError when the API refuses. Loaders and actions
// call these; components never do.
import { apiGet, apiPost, apiPostZonderAntwoord, apiPut } from './client';
import {
  Bron,
  Inkomsten,
  LhkRij,
  type LhkStatus,
  Loonheffingskorting,
  type NieuweLijfrente,
  Prognose,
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

export const setLoonheffingskorting = (bronId: string, status: LhkStatus): Promise<LhkRij> =>
  apiPut(`/loonheffingskorting/${encodeURIComponent(bronId)}`, { status }, LhkRij);

/** The forecast; `instantie` is the payer that keeps the loonheffingskorting in scenario B. */
export const getPrognose = (instantie?: string): Promise<Prognose> =>
  apiGet(
    `/prognoses/${BELASTINGJAAR}${
      instantie === undefined ? '' : `?${new URLSearchParams({ instantie }).toString()}`
    }`,
    Prognose
  );
