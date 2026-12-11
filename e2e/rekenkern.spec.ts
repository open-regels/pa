// The engine probe's decision (fixtures/rekenkern.ts), without a browser or a server: the three
// cases the walkthroughs tell apart. Uses Playwright's own `test`: no page, no CSP watcher.
import { expect, test } from '@playwright/test';

import { besluit, NIET_BESCHIKBAAR } from './fixtures/rekenkern';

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
