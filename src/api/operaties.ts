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

/** Adds a self-declared lijfrente; the amounts are sent exactly as typed. */
export const addInkomsten = (body: NieuweLijfrente): Promise<Bron> =>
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
