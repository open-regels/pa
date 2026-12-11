// The engine probe's decision (fixtures/rekenkern.ts), without a browser or a server: the three
// cases the walkthroughs tell apart. Uses Playwright's own `test`: no page, no CSP watcher.
import { expect, test } from '@playwright/test';

import { besluit, engineVereist, NIET_BESCHIKBAAR } from './fixtures/rekenkern';

const OPERATON = 'http://localhost:8081/engine-rest';

test('runs the walkthroughs when the API calculates', () => {
  expect(besluit({ api: { status: 200 }, operaton: OPERATON })).toEqual({ soort: 'draaien' });
});

test('runs them on any other failure, so a broken API fails rather than skips', () => {
  for (const status of [400, 404, 500]) {
    expect(besluit({ api: { status, title: 'x' }, operaton: OPERATON }).soort).toBe('draaien');
  }
  expect(besluit({ api: { status: 503, title: 'iets anders' }, operaton: OPERATON }).soort).toBe(
    'draaien'
  );
});

test('skips them when the API gives 503 and Operaton does not answer', () => {
  const uitkomst = besluit({
    api: { status: 503, title: NIET_BESCHIKBAAR },
    operatonAntwoordt: false,
    operaton: OPERATON,
  });
  expect(uitkomst.soort).toBe('overslaan');
  expect(uitkomst.soort === 'overslaan' && uitkomst.reden).toMatch(/^Operaton not reachable: /);
});

test('fails them instead of skipping when the engine is required (CI)', () => {
  const uitkomst = besluit({
    api: { status: 503, title: NIET_BESCHIKBAAR },
    operatonAntwoordt: false,
    operaton: OPERATON,
    vereist: true,
  });
  expect(uitkomst.soort).toBe('falen');
  expect(uitkomst.soort === 'falen' && uitkomst.reden).toMatch(/^Operaton not reachable: /);
  expect(uitkomst.soort === 'falen' && uitkomst.reden).toContain('PA_E2E_ENGINE_REQUIRED is set');
});

test('requires the engine for any value of PA_E2E_ENGINE_REQUIRED but unset, empty, 0 or false', () => {
  for (const waarde of ['1', 'true', 'yes', ' 1 ']) expect(engineVereist(waarde)).toBe(true);
  for (const waarde of [undefined, '', '0', 'false', 'FALSE']) {
    expect(engineVereist(waarde)).toBe(false);
  }
});

test('in CI, points a missing calculation at the step that deploys the DMN', () => {
  const uitkomst = besluit({
    api: { status: 503, title: NIET_BESCHIKBAAR },
    operatonAntwoordt: true,
    operaton: OPERATON,
    vereist: true,
  });
  expect(uitkomst.soort).toBe('falen');
  expect(uitkomst.soort === 'falen' && uitkomst.reden).toContain(
    "see the step 'Deploy the DMN to the test engine'"
  );
});

test('fails them when the API gives 503 while Operaton answers: the DMN is not deployed', () => {
  const uitkomst = besluit({
    api: { status: 503, title: NIET_BESCHIKBAAR },
    operatonAntwoordt: true,
    operaton: OPERATON,
  });
  expect(uitkomst.soort).toBe('falen');
  expect(uitkomst.soort === 'falen' && uitkomst.reden).toContain(
    'Operaton answers at http://localhost:8081/engine-rest but the calculation is unavailable'
  );
  expect(uitkomst.soort === 'falen' && uitkomst.reden).toContain(
    'bash scripts/deploy-dmn-local.sh'
  );
});
