// Playwright walkthroughs on the built site, served by `vite preview` with the API and the
// deployed sites' headers (CSP included). Chromium only. Ported from LVG's playwright.config.ts.
//
// `npm run test:e2e` makes two builds, because VITE_SCENARIOS is fixed at build time, and leaves
// dist/ (what `npm run build` makes and the workflows deploy) untouched:
// - dist-scenarios/, with the scenario switch (`--mode scenarios`, .env.scenarios), as the acceptance
//   site; served on PORT, walked at a desktop and a mobile size;
// - dist-zonder-scenarios/, without it, as the stable release; served on PORT_ZONDER and
//   walked only by the tests tagged @zonder-scenarios.
// Both ports are the walkthroughs' own: not the dev server (5173), the local Operaton (8081) or
// the Linked Data Explorer (3001).
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const PORT_ZONDER = 4174;
const CI = Boolean(process.env.CI);
const ZONDER = /@zonder-scenarios/;

const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } };

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      grepInvert: ZONDER,
      use: desktop,
    },
    {
      name: 'mobiel',
      grepInvert: ZONDER,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'zonder-scenarios',
      grep: ZONDER,
      use: { ...desktop, baseURL: `http://localhost:${PORT_ZONDER}` },
    },
  ],
  webServer: [
    // Each server runs in the mode its build was made in. Vite allows one preview per project
    // and mode, so the two modes also let both run at once.
    //
    // `--bypass-lock`: on Windows, Playwright's teardown stops `vite preview` without its exit
    // handler, so a lock file stays in node_modules/.vite/lock/. When Windows reuses the PID it
    // names, Vite takes the lock as live and refuses to start, pointing at a process that is no
    // preview. `--strictPort` already refuses a second server on the same port, so the lock adds
    // nothing here.
    {
      command: `npm run preview -- --mode scenarios --port ${PORT} --strictPort --bypass-lock --outDir dist-scenarios`,
      url: `http://localhost:${PORT}/`,
      reuseExistingServer: !CI,
    },
    {
      command: `npm run preview -- --port ${PORT_ZONDER} --strictPort --bypass-lock --outDir dist-zonder-scenarios`,
      url: `http://localhost:${PORT_ZONDER}/`,
      reuseExistingServer: !CI,
    },
  ],
});
