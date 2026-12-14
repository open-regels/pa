import { readFileSync } from 'node:fs';

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { configDefaults } from 'vitest/config';

import { markeerIndexTitel } from './src/lib/siteInfo.ts';
import { luxCssPlugin } from './vite/luxCssPlugin.js';
import { paApiPlugin } from './vite/paApiPlugin.js';
import { socialMetaPlugin } from './vite/socialMetaPlugin.js';
import { swaHeadersPlugin } from './vite/swaHeadersPlugin.js';

// The release number, shown in the build line. package.json is the one place it is bumped;
// the define applies to the dev server, the build and Vitest alike.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig(({ mode }) => {
  // VITE_SITE_URL is set by each deploy workflow and absent locally. The tab title in
  // index.html is marked from it as the pages mark theirs (src/lib/siteInfo.ts), so the tab is
  // right before any script runs, as LVG does.
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const siteUrl = env.VITE_SITE_URL;

  // VITE_SCENARIOS=aan shows the scenario switch in the test band (src/shell/ScenarioKeuze.tsx).
  // The acc workflow and its previews set it, the stable workflow does not, and the dev server
  // (mode `development`) has it on unless the environment says otherwise, as the spec's "acc,
  // previews, local". Vite reads VITE_ variables from process.env after this function returns,
  // so setting it here reaches import.meta.env. Vitest runs in mode `test`: tests stub it.
  //
  // The build line (VITE_BUILD_SHA, VITE_BUILD_RUN) needs nothing here: each deploy workflow sets
  // both on its build step, and src/lib/buildInfo.ts reads them, or shows `lokale build`.
  //
  // VITE_FEEDBACK=aan builds the feedback form (src/shell/feedbackSchakelaar.ts) and is defaulted
  // the same way: on in the dev server, set by the acc workflow, never in the stable build.
  if (mode === 'development' && env.VITE_SCENARIOS === undefined) {
    process.env.VITE_SCENARIOS = 'aan';
  }
  if (mode === 'development' && env.VITE_FEEDBACK === undefined) {
    process.env.VITE_FEEDBACK = 'aan';
  }
  const pageTitle = {
    name: 'environment-page-title',
    transformIndexHtml: (html) => markeerIndexTitel(html, siteUrl),
  };

  return {
    define: { __APP_VERSION__: JSON.stringify(version) },
    // pageTitle marks the tab title in index.html on the acceptance site.
    // socialMetaPlugin writes the link-preview tags, with the acceptance or the stable card.
    // luxCssPlugin moves the LUX components' styles into a stylesheet, so the strict CSP holds.
    // swaHeadersPlugin gives `vite preview` the deployed sites' headers, including the CSP.
    // paApiPlugin serves the PA API on /api/ in `vite` and `vite preview`, from the same handler
    // as the Azure function.
    plugins: [
      react(),
      pageTitle,
      socialMetaPlugin(siteUrl),
      luxCssPlugin(),
      swaHeadersPlugin(),
      paApiPlugin(),
    ],
    test: {
      // The API has its own package, Node version and test run (`npm run test:api`).
      // e2e/ holds the Playwright walkthroughs, run by Playwright itself. scripts/ holds
      // self-contained Node script tests, run by `npm run test:scripts`. docs/ holds no tests (a
      // handoff folder dropped there may carry copies). A test that needs a DOM
      // opts in per file with `// @vitest-environment jsdom`.
      exclude: [...configDefaults.exclude, 'api/**', 'e2e/**', 'scripts/**', 'docs/**'],
      // jest-dom matchers, and a clean DOM after each test.
      setupFiles: ['src/test/setup.ts'],
    },
  };
});
