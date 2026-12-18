// `npm run deploy:dmn:test` (plan Task 36): deploys the model in `dmn/` unchanged, under its own
// decision keys (`pa_prognose_2026` and the rest), to a THROWAWAY test engine, so the walkthroughs'
// `vite preview` API can evaluate it. The deploy workflows run it against the Operaton service
// container of their job, after `npm run test:dmn` has passed on the same engine.
//
// It refuses unless the engine passes the checks in wegwerp.js (PA_THROWAWAY_ENGINE=1, an explicit
// local OPERATON_BASE_URL, no `pa-dmn` deployment on the engine), because:
// - it deploys under the production key. The DMN tests never do that (Part 4 final review, I2):
//   the owner's local engine is shared with the dev server, which evaluates the newest version
//   of `pa_prognose_2026`, and a deployment there goes through `bash scripts/deploy-dmn-local.sh`,
//   which validates with the Linked Data Explorer first. This script does not validate: in CI
//   the step `Validate the DMN` has done that before it runs. It is meant only for an engine
//   that lives as long as one CI job;
// - engine.js still refuses any host but `localhost` and `127.0.0.1`, so it never reaches a
//   public engine either way.
//
// The deployment is named `pa-dmn-test-walkthroughs` (engine.js's `pa-dmn-test-` prefix for test
// deployments), with deploy-changed-only. It prints the deployed version and definition id of
// `pa_prognose_2026`, which the API evaluates. Credentials and request bodies are never printed.
import { readdir, readFile } from 'node:fs/promises';

import { deploy, huidigeDefinitie } from './engine.js';
import { controleerWegwerpEngine } from './wegwerp.js';

const DMN_DIR = new URL('../../../dmn/', import.meta.url);
const DEPLOYMENT = 'walkthroughs';
const BESLISSING = 'pa_prognose_2026';

async function main() {
  await controleerWegwerpEngine();
  const names = (await readdir(DMN_DIR)).filter((name) => name.endsWith('.dmn')).sort();
  if (names.length === 0) throw new Error('No .dmn files in dmn/');
  const files = await Promise.all(
    names.map(async (name) => ({ name, xml: await readFile(new URL(name, DMN_DIR), 'utf8') }))
  );
  console.log(`Deploying ${names.join(', ')} as deployment pa-dmn-test-${DEPLOYMENT}`);
  await deploy(DEPLOYMENT, files);
  const { versie, definitieId } = await huidigeDefinitie(DEPLOYMENT, BESLISSING);
  console.log(`Active: ${BESLISSING} version ${versie}, definition id ${definitieId}`);
}

try {
  await main();
} catch (error) {
  // The message only: engine.js's errors carry the status and the engine's error type.
  console.error(`deploy:dmn:test: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
