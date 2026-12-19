// Vite plugin: serves the PA API on /api/ in the dev server and in `vite preview`, with the
// same core handler Azure runs, so neither needs Azure tooling. Operaton settings stay in
// this server process; nothing here reaches the browser bundle.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { loadEnv } from 'vite';

// The local Operaton and its demo login are the API's own defaults (operatonConfig), which
// it applies only to the local engine. Setting them here as well would send the demo login
// to any engine set in OPERATON_BASE_URL.
const DEFAULTS = {
  PA_SCENARIOS: 'on',
};

// Locally the feedback form is on: the environment is `lokaal` and the captcha has a fixed
// development key. Only in the dev server and the scenarios build (the walkthroughs), never
// in a stable-like build, so the stable preview answers the feedback routes with 404. No
// GITLAB_ key is defaulted: without a token the API reports the issue as not sent.
const FEEDBACK_MODES = ['development', 'scenarios'];
const FEEDBACK_DEFAULTS = {
  PA_OMGEVING: 'lokaal',
  ALTCHA_HMAC_KEY: 'pa-ontwikkelsleutel',
};

// Vite's loadEnv reads .env.local in every mode, and that is where the owner keeps a
// GITLAB_TOKEN. GITLAB_ settings are read in the dev server only, so the walkthroughs (the
// scenarios preview) and a stable-like preview never post a work item to GitLab.
// A PA_OMGEVING in .env.local would also reach the stable preview (port 4174) and open the
// feedback routes there: the stable 404 walkthrough relies on it being unset.
// REGELVERSIES_ has the address of the published versions, which the API reads only together with
// a public engine (api/src/regels/regelversies.js).
const PREFIXES = ['OPERATON_', 'REGELVERSIES_', 'PA_', 'LDE_', 'ALTCHA_'];
const DEV_PREFIXES = [...PREFIXES, 'GITLAB_'];

/** The API's settings for local development: .env files over the defaults. */
export function devApiEnv(mode, cwd) {
  return {
    ...DEFAULTS,
    ...(FEEDBACK_MODES.includes(mode) ? FEEDBACK_DEFAULTS : {}),
    ...loadEnv(mode, cwd, mode === 'development' ? DEV_PREFIXES : PREFIXES),
  };
}

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });

/** Connect middleware around the core handler. */
export function createApiMiddleware(handle, env) {
  return async (req, res) => {
    try {
      const method = (req.method ?? 'GET').toUpperCase();
      // Connect strips the mount path from req.url; originalUrl keeps /api/...
      const url = new URL(req.originalUrl ?? req.url, 'http://localhost');
      const response = await handle(
        {
          method,
          path: url.pathname,
          headers: req.headers,
          query: Object.fromEntries(url.searchParams),
          body: method === 'GET' || method === 'HEAD' ? undefined : await readBody(req),
        },
        env
      );
      res.statusCode = response.status;
      for (const [name, value] of Object.entries(response.headers ?? {})) {
        res.setHeader(name, value);
      }
      const { body } = response;
      res.end(body === undefined ? undefined : JSON.stringify(body));
    } catch (error) {
      // The name only: a message can carry request data, as in the API itself.
      console.error('[pa-api dev]', error instanceof Error ? error.name : typeof error);
      res.statusCode = 500;
      res.end();
    }
  };
}

// Node's own import, not Vite's module loader: the API is a separate Node package with its
// own dependencies. Changes in api/ need a server restart. The import happens when a server
// is configured, never when this file is loaded.
async function mountApi(server, root, env) {
  const routerUrl = pathToFileURL(path.join(root, 'api/src/core/router.js')).href;
  const { handle } = await import(routerUrl);
  server.middlewares.use('/api/', createApiMiddleware(handle, env));
}

export function paApiPlugin() {
  let env;
  let root;
  return {
    name: 'pa-api',
    // The dev server and preview only: not in a build, and not in Vitest, which also starts a
    // server.
    apply: (_config, { command }) => command === 'serve' && !process.env.VITEST,
    configResolved(config) {
      root = config.root;
      env = devApiEnv(config.mode, root);
    },
    // The dev server and `vite preview` serve the API the same way, so the walkthroughs run
    // the built site against the real API.
    configureServer: (server) => mountApi(server, root, env),
    configurePreviewServer: (server) => mountApi(server, root, env),
  };
}
