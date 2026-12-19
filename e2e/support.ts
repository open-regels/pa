// Shared set-up for the walkthroughs. Ported from LVG's e2e/support.ts and extended in Task 34.
//
// Every test fails on a Content Security Policy violation: one reported on the console, and one
// the page's own `securitypolicyviolation` event reports (an init script, which the CSP does not
// govern, turns each event into a console message the same listener collects). Every document
// the test loads must also carry the deployed CSP header, or the check proves nothing.
// `expectAccessible` runs axe for WCAG 2.2 AA.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test as base } from '@playwright/test';

import { peilRekenkern } from './fixtures/rekenkern';

/** What `bewaakCsp` collects for one page. */
export type CspBewaking = { schendingen: string[]; documenten: { url: string; csp?: string }[] };

const MELDING = 'Content Security Policy';

/**
 * Watches one page for CSP violations and records the CSP header of every document it loads.
 * Call before the first navigation. The fixture does this for `page`; a test with a page of its
 * own (a second tab or browser context) calls it and `controleerCsp` itself.
 */
export async function bewaakCsp(page: Page): Promise<CspBewaking> {
  const bewaking: CspBewaking = { schendingen: [], documenten: [] };
  await page.addInitScript((melding) => {
    document.addEventListener('securitypolicyviolation', (gebeurtenis) => {
      console.error(
        `${melding} violation: ${gebeurtenis.violatedDirective} ${gebeurtenis.blockedURI}`
      );
    });
  }, MELDING);
  page.on('console', (bericht) => {
    if (bericht.text().includes(MELDING)) bewaking.schendingen.push(bericht.text());
  });
  page.on('response', (antwoord) => {
    if (antwoord.request().resourceType() !== 'document') return;
    bewaking.documenten.push({
      url: antwoord.url(),
      csp: antwoord.headers()['content-security-policy'],
    });
  });
  return bewaking;
}

/** No violation, and every loaded document carried the strict CSP (spec, "Privacy and security"). */
export function controleerCsp({ schendingen, documenten }: CspBewaking): void {
  expect(schendingen, 'Content Security Policy violations').toEqual([]);
  for (const { url, csp } of documenten) {
    expect(csp, `CSP header on ${url}`).toBeDefined();
    expect(csp, `CSP on ${url}`).toContain("script-src 'self'");
    expect(csp, `CSP on ${url}`).toContain("style-src 'self'");
    expect(csp, `CSP on ${url}`).not.toContain('unsafe-');
  }
}

export const test = base.extend<{ cspBewaking: CspBewaking }>({
  cspBewaking: [
    async ({ page }, use) => {
      const bewaking = await bewaakCsp(page);
      await use(bewaking);
      controleerCsp(bewaking);
    },
    { auto: true },
  ],
});

export { expect };

export async function expectAccessible(page: Page): Promise<void> {
  const resultaat = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(resultaat.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}×)`)).toEqual([]);
}

/** Names in the run report which branch the walkthrough took (review, Task 29). */
export function tak(beschrijving: string): void {
  test.info().annotations.push({ type: 'tak', description: beschrijving });
}

/** Text with Intl's no-break spaces as ordinary ones. */
export const gewoon = (tekst: string | null | undefined): string =>
  (tekst ?? '').replace(/\s+/g, ' ').trim();

/** The text of each cell of a table row, with Intl's no-break spaces as ordinary ones. */
export const cellen = async (rij: Locator): Promise<string[]> =>
  (await rij.locator('th, td').allTextContents()).map(gewoon);

/** The step indicator's links (owner's decision of 11 December 2026, next-step link). */
export const volgendeStap = (page: Page): Locator =>
  page.getByRole('link', { name: 'Volgende stap', exact: true });
export const vorigeStap = (page: Page): Locator =>
  page.getByRole('link', { name: 'Vorige stap', exact: true });

/** The most Tab presses a walkthrough makes to reach something. */
export const MAX_TABS = 60;

const heeftFocus = (doel: Locator) => doel.evaluate((el) => el === document.activeElement);

/** Presses Tab (or Shift+Tab) until `doel` has focus; fails when it is not reachable. */
export async function tabNaar(page: Page, doel: Locator, terug = false) {
  await expect(doel).toBeVisible({ timeout: 15_000 });
  for (let stap = 0; stap < MAX_TABS; stap += 1) {
    if (await heeftFocus(doel)) return;
    await page.keyboard.press(terug ? 'Shift+Tab' : 'Tab');
  }
  await expect(doel, `reachable with ${terug ? 'Shift+Tab' : 'Tab'}`).toBeFocused();
}

/** The test band's scenario switch, by the label it shows (Task 22: not the person's name). */
export const SCENARIO_LABEL = {
  bram: 'Loonheffingskorting bij meer instanties',
  'lhk-een': 'Loonheffingskorting bij één instantie',
  'lhk-onbekend': 'Loonheffingskorting onbekend',
  'lh-ontbreekt': 'Loonheffing ontbreekt',
} as const;

/** Chooses a scenario in the test band; the switch goes to `/` (spec, "The shell"). */
export async function kiesScenario(page: Page, scenario: keyof typeof SCENARIO_LABEL) {
  await page.goto('/');
  await page
    .getByRole('combobox', { name: 'Scenario:' })
    .selectOption({ label: SCENARIO_LABEL[scenario] });
  await expect(page).toHaveURL('/');
}

/**
 * The walkthroughs that assert the rule engine's figures (fixtures/rekenkern.ts). Without the
 * engine they are skipped with the reason, never passed on its 503 card; with
 * PA_E2E_ENGINE_REQUIRED=1 (the deploy workflows, which run a throwaway Operaton) they fail
 * instead. With the engine up but no calculation (the DMN not deployed or outdated) they fail
 * with what to do.
 */
export const testMetRekenkern = test.extend<{ rekenkern: void }>({
  rekenkern: [
    async ({ request }, use, testInfo) => {
      const uitkomst = await peilRekenkern(request);
      if (uitkomst.soort === 'falen') throw new Error(uitkomst.reden);
      if (uitkomst.soort === 'overslaan') testInfo.skip(true, uitkomst.reden);
      await use();
    },
    { auto: true },
  ],
});
