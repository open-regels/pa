// The CSP check checked (Task 34): the preview serves the deployed Content-Security-Policy, and
// the walkthroughs' watcher (support.ts, `bewaakCsp`) does see a violation. Without both, a green
// walkthrough would prove nothing about the CSP. Uses Playwright's own `test`, since this one
// causes a violation on purpose.
import { expect, test } from '@playwright/test';

import { bewaakCsp } from './support';

test('the preview serves the strict CSP and the watcher sees a violation', async ({ page }) => {
  const bewaking = await bewaakCsp(page);
  const antwoord = await page.goto('/');
  const csp = antwoord?.headers()['content-security-policy'];
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("script-src 'self'");
  expect(csp).toContain("style-src 'self'");
  expect(csp).not.toContain('unsafe-');
  expect(bewaking.schendingen).toEqual([]);

  // An inline style attribute in parsed markup: the CSP blocks it and the page reports it.
  await page.evaluate(() => {
    const doos = document.createElement('div');
    doos.innerHTML = '<p style="color: red">CSP-proef</p>';
    document.body.append(doos);
  });

  await expect
    .poll(() => bewaking.schendingen.filter((s) => s.includes('violation: style-src')).length)
    .toBeGreaterThan(0);
});
