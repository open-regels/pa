// Whether the walkthroughs that assert the rule engine's figures can run (Task 34, fix round 1).
// The preview's API answers 503 `De berekening is nu niet beschikbaar` for any Operaton failure:
// the engine down, but also a decision not deployed or an outdated deployment. Only the first is
// a reason to skip. So on that 503 the probe asks Operaton itself whether it answers, read-only
// and without credentials: any HTTP answer (401 included) means it is up, and the walkthroughs
// fail with what to do instead of skipping. It never starts, stops or changes Operaton.
import { randomUUID } from 'node:crypto';

import { type APIRequestContext } from '@playwright/test';
import { loadEnv } from 'vite';

export const NIET_BESCHIKBAAR = 'De berekening is nu niet beschikbaar';

/** The API's own default (api/src/operaton/client.js), for when OPERATON_BASE_URL is not set. */
const STANDAARD_OPERATON = 'http://localhost:8081/engine-rest';

export type Besluit =
  { soort: 'draaien' } | { soort: 'overslaan'; reden: string } | { soort: 'falen'; reden: string };

export type Waarneming = {
  /** The status and title of the API's answer to GET /api/v1/prognoses/2026. */
  api: { status: number; title?: string };
  /** Whether Operaton gave any HTTP answer; asked only on the API's 503. */
  operatonAntwoordt?: boolean;
  operaton: string;
  /**
   * Whether the engine must answer (PA_E2E_ENGINE_REQUIRED, set to 1 by the deploy workflows,
   * which start a throwaway Operaton for the job): then "not reachable" fails instead of
   * skipping, so CI never passes the engine walkthroughs by skipping them.
   */
  vereist?: boolean;
};

/** Read from the environment by `peilRekenkern`; the deploy workflows set it to 1. */
export const ENGINE_VEREIST = 'PA_E2E_ENGINE_REQUIRED';

/**
 * Whether a value of PA_E2E_ENGINE_REQUIRED requires the engine: any value but unset, empty,
 * `0` or `false`, so a spelling such as `true` cannot quietly allow skips again.
 */
export const engineVereist = (waarde: string | undefined): boolean =>
  waarde !== undefined && !['', '0', 'false'].includes(waarde.trim().toLowerCase());

/** What the walkthroughs do, from what the probe saw. Pure: tested in rekenkern.spec.ts. */
export function besluit({ api, operatonAntwoordt, operaton, vereist }: Waarneming): Besluit {
  if (api.status !== 503 || api.title !== NIET_BESCHIKBAAR) return { soort: 'draaien' };
  if (operatonAntwoordt) {
    return {
      soort: 'falen',
      reden: `Operaton answers at ${operaton} but the calculation is unavailable (the API gave 503 "${NIET_BESCHIKBAAR}"): ${
        vereist
          ? "in CI, see the step 'Deploy the DMN to the test engine' (npm run deploy:dmn:test --prefix api)"
          : 'deploy the DMN to the local Operaton (bash scripts/deploy-dmn-local.sh)'
      }`,
    };
  }
  const reden = `Operaton not reachable: no answer at ${operaton}, and the preview's API answered GET /api/v1/prognoses/2026 with 503 "${NIET_BESCHIKBAAR}"`;
  if (vereist) {
    return {
      soort: 'falen',
      reden: `${reden}; ${ENGINE_VEREIST} is set, so the engine walkthroughs must run here and may not be skipped`,
    };
  }
  return { soort: 'overslaan', reden };
}

/**
 * The engine the preview's API calls: OPERATON_BASE_URL as `vite preview --mode scenarios` reads
 * it (paApiPlugin's devApiEnv: the environment and the .env files), else the API's default.
 */
export function operatonAdres(): string {
  const env = loadEnv('scenarios', process.cwd(), ['OPERATON_']);
  return (env.OPERATON_BASE_URL || STANDAARD_OPERATON).replace(/\/+$/, '');
}

/** Whether Operaton gives any HTTP answer to a read-only GET without credentials. */
export async function operatonAntwoordt(adres: string): Promise<boolean> {
  try {
    await fetch(`${adres}/version`, { signal: AbortSignal.timeout(5_000) });
    return true;
  } catch {
    return false;
  }
}

let peiling: Promise<Besluit> | undefined;

/** Asks once per worker: the preview's API on a new session, then Operaton only on its 503. */
export function peilRekenkern(request: APIRequestContext): Promise<Besluit> {
  peiling ??= (async () => {
    const antwoord = await request.get('/api/v1/prognoses/2026', {
      headers: { 'X-PA-Sessie': randomUUID() },
      timeout: 30_000,
    });
    const status = antwoord.status();
    const title =
      status === 503 ? ((await antwoord.json()) as { title?: string }).title : undefined;
    const operaton = operatonAdres();
    const waarneming: Waarneming = {
      api: { status, title },
      operaton,
      vereist: engineVereist(process.env[ENGINE_VEREIST]),
    };
    if (status === 503) waarneming.operatonAntwoordt = await operatonAntwoordt(operaton);
    return besluit(waarneming);
  })();
  return peiling;
}
