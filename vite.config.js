import { readFileSync } from 'node:fs';

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { configDefaults } from 'vitest/config';

import { luxCssPlugin } from './vite/luxCssPlugin.js';
import { paApiPlugin } from './vite/paApiPlugin.js';
import { swaHeadersPlugin } from './vite/swaHeadersPlugin.js';

// The release number, shown in the build line. package.json is the one place it is bumped;
// the define applies to the dev server, the build and Vitest alike.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  // luxCssPlugin moves the LUX components' styles into a stylesheet, so the strict CSP holds.
  // swaHeadersPlugin gives `vite preview` the deployed sites' headers, including the CSP.
  // paApiPlugin serves the PA API on /api/ in `vite` and `vite preview`, from the same handler
  // as the Azure function.
  plugins: [react(), luxCssPlugin(), swaHeadersPlugin(), paApiPlugin()],
  test: {
    // The API has its own package, Node version and test run (`npm run test:api`).
    // e2e/ holds the Playwright walkthroughs, run by Playwright itself. scripts/ holds
    // self-contained Node script tests, run by `npm run test:scripts`. A test that needs a DOM
    // opts in per file with `// @vitest-environment jsdom`.
    exclude: [...configDefaults.exclude, 'api/**', 'e2e/**', 'scripts/**'],
  },
});
