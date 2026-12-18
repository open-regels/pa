// The guard of `npm run deploy:dmn:test` (deploy-model.js): proves, as far as it can, that the
// engine is a throwaway one before the model is deployed there under its production keys.
//
// 1. PA_THROWAWAY_ENGINE=1 must be set (the deploy workflows set it on that one step);
// 2. OPERATON_BASE_URL must be set explicitly: no default, so the owner's engine on
//    localhost:8081 is never chosen by leaving it out;
// 3. its host must be `localhost` or `127.0.0.1` (engine.js's `localConfig`);
// 4. the engine must not hold a deployment named `pa-dmn`: that is the PA's own deployment
//    (bash scripts/deploy-dmn-local.sh), so the engine is in use and not a throwaway one. Other
//    deployments (an image's examples, other projects, the tests' `pa-dmn-test-*`) are ignored.
//    One read-only GET, by name (`/deployment?name=pa-dmn`), so a long, paged list of deployments
//    cannot hide it.
//
// Errors carry no credentials and no response body.
import { localConfig } from './engine.js';

export const PA_DEPLOYMENT = 'pa-dmn';

/**
 * Resolves when the engine may take the model; throws with the reason otherwise. Reads
 * `process.env`; makes one request (GET /deployment?name=pa-dmn), and none when an earlier check
 * fails.
 */
export async function controleerWegwerpEngine() {
  if (process.env.PA_THROWAWAY_ENGINE !== '1') {
    throw new Error(
      'refused: this deploys the model under its production keys without validating it itself, so it ' +
        'runs only against a throwaway engine (the CI service container). Set ' +
        'PA_THROWAWAY_ENGINE=1 there. For the local Operaton use bash scripts/deploy-dmn-local.sh.'
    );
  }
  if (!process.env.OPERATON_BASE_URL) {
    throw new Error('refused: set OPERATON_BASE_URL to the throwaway engine; there is no default.');
  }
  const config = localConfig();
  const token = Buffer.from(`${config.user}:${config.password}`).toString('base64');
  const response = await fetch(
    `${config.baseUrl}/deployment?name=${encodeURIComponent(PA_DEPLOYMENT)}`,
    {
      headers: { Authorization: `Basic ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
      redirect: 'error',
    }
  );
  if (!response.ok) {
    throw new Error(`refused: reading the engine's deployments failed (${response.status})`);
  }
  const deployments = await response.json();
  if (!Array.isArray(deployments)) {
    throw new Error("refused: the engine's list of deployments is not a list");
  }
  // The engine filters by name already; checking the name again keeps an engine that ignored the
  // filter from passing on a list of other deployments.
  if (deployments.some((deployment) => deployment?.name === PA_DEPLOYMENT)) {
    throw new Error(
      `refused: the engine already holds the PA's deployment ${PA_DEPLOYMENT}, so it is not a ` +
        'throwaway engine.'
    );
  }
}
