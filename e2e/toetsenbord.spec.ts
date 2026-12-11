// Bram's path by keyboard only (Task 34; WCAG 2.1.1, 2.4.3): Tab and Shift+Tab to move, Enter
// and Space to follow a link or press a button, typing in the fields, and the arrow keys in a
// radio group. No click and no `fill`. After every navigation focus is on the new page's H1; on
// the first load the skip link is the first Tab stop (Part 5 decision on focus). Screens 4 to 8
// need the rule engine: without the local Operaton the walk is skipped with the reason.
import { type Locator, type Page } from '@playwright/test';

import { LIJFRENTE, LIJFRENTE_KAART } from './fixtures/lijfrente';
import { expect, expectAccessible, testMetRekenkern as test } from './support';

const MAX_STAPPEN = 60;

const heeftFocus = (doel: Locator) => doel.evaluate((el) => el === document.activeElement);

/** Presses Tab (or Shift+Tab) until `doel` has focus; fails when it is not reachable. */
async function tabNaar(page: Page, doel: Locator, terug = false) {
  await expect(doel).toBeVisible({ timeout: 15_000 });
  for (let stap = 0; stap < MAX_STAPPEN; stap += 1) {
    if (await heeftFocus(doel)) return;
    await page.keyboard.press(terug ? 'Shift+Tab' : 'Tab');
  }
  await expect(doel, `reachable with ${terug ? 'Shift+Tab' : 'Tab'}`).toBeFocused();
}

/** Moves through a radio group with the arrow keys until `keuze` is checked. */
async function kiesMetPijlen(page: Page, groep: Locator, keuze: Locator) {
  // Tab enters the group once, on its checked radio or else its first.
  await expect(groep).toBeVisible({ timeout: 15_000 });
  for (let stap = 0; stap < MAX_STAPPEN; stap += 1) {
    if (await groep.evaluate((g) => g.contains(document.activeElement))) break;
    await page.keyboard.press('Tab');
  }
  await expect(groep.getByRole('radio').and(page.locator(':focus'))).toHaveCount(1);
  for (let stap = 0; stap < 10; stap += 1) {
    if (await keuze.isChecked()) break;
    await page.keyboard.press('ArrowDown');
  }
  await expect(keuze).toBeChecked();
  await expect(keuze).toBeFocused();
}

/** Expects the page at `pad` with its H1 focused, and runs axe there (focus stays put). */
async function opPagina(page: Page, pad: string | RegExp, titel: string) {
  await expect(page).toHaveURL(pad);
  const kop = page.getByRole('heading', { level: 1, name: titel });
  await expect(kop).toBeFocused();
  await expectAccessible(page);
  await expect(kop).toBeFocused();
}

const link = (page: Page, naam: string) => page.getByRole('link', { name: naam, exact: true });

test("Bram's path by keyboard only, with focus on each H1", async ({ page }) => {
  // Every screen by keyboard, each waiting for the API and the rule engine.
  test.setTimeout(120_000);
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Naar de inhoud' })).toBeFocused();

  // 1a → 1b → 2.
  await tabNaar(page, link(page, 'Start mijn overzicht'));
  await page.keyboard.press('Enter');
  await opPagina(page, '/situatie', 'Uw persoonlijke situatie');
  await tabNaar(page, link(page, 'Naar uw inkomsten'));
  await page.keyboard.press('Enter');
  await opPagina(page, '/inkomsten', 'Deze inkomsten hebben we gevonden');

  // 2b: the lijfrente, typed.
  await tabNaar(page, link(page, 'Inkomsten toevoegen'));
  await page.keyboard.press('Enter');
  await opPagina(page, '/inkomsten/toevoegen', 'Inkomsten toevoegen');
  await tabNaar(page, page.getByLabel(LIJFRENTE.uitvoerder.label));
  await page.keyboard.type(LIJFRENTE.uitvoerder.waarde);
  for (const { label, waarde } of LIJFRENTE.bedragen) {
    await tabNaar(page, page.getByLabel(label, { exact: true }));
    await page.keyboard.type(waarde);
  }
  const groep = page.getByRole('group', { name: LIJFRENTE.korting.groep });
  await kiesMetPijlen(page, groep, groep.getByRole('radio', { name: LIJFRENTE.korting.keuze }));
  await tabNaar(page, page.getByRole('button', { name: 'Toevoegen' }));
  await page.keyboard.press('Enter');
  await opPagina(page, '/inkomsten', 'Deze inkomsten hebben we gevonden');
  await expect(page.getByRole('region', { name: LIJFRENTE_KAART })).toBeVisible();

  // 2 → 3, with Space on the button.
  await tabNaar(page, page.getByRole('button', { name: 'Inkomsten bevestigen' }));
  await page.keyboard.press('Space');
  await opPagina(page, '/loonheffingskorting', 'Controleer uw loonheffingskorting');

  // 3 → 4 → 5.
  await tabNaar(page, link(page, 'Klopt, ga verder'));
  await page.keyboard.press('Enter');
  await opPagina(page, '/inkomen', 'Uw verwachte inkomen');
  await tabNaar(page, link(page, 'Naar uw belastingprognose'));
  await page.keyboard.press('Enter');
  await opPagina(page, '/prognose', 'Uw belastingprognose');

  // 5 → 6 back up the page: Shift+Tab from the H1 to the step indicator's Volgende stap.
  await expect(link(page, 'Bekijk berekening')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Uw belastingprognose' })).toBeFocused();
  await tabNaar(page, link(page, 'Volgende stap'), true);
  await page.keyboard.press('Enter');
  await opPagina(page, '/uitleg', 'Uw belasting uitgelegd');

  // 6 → 7: B with Metabo BV, chosen with the arrow keys and sent with Enter.
  await tabNaar(page, link(page, 'Vergelijk wat u kunt doen'));
  await page.keyboard.press('Enter');
  await opPagina(page, '/scenarios', 'Wat gebeurt er als u uw situatie aanpast?');
  const instanties = page.getByRole('group', { name: 'Bij welke instantie houdt u de korting?' });
  await kiesMetPijlen(page, instanties, instanties.getByRole('radio', { name: 'Metabo BV' }));
  await tabNaar(page, page.getByRole('button', { name: 'Bereken opnieuw' }));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/scenarios\?instantie=b-[0-9a-z]{4}$/);
  await expect(page.getByRole('button', { name: 'Bereken opnieuw' })).toBeFocused();
  await expect(instanties.getByRole('radio', { name: 'Metabo BV' })).toBeChecked();

  // 7 → 8.
  await tabNaar(page, link(page, 'Naar uw volgende stap'));
  await page.keyboard.press('Enter');
  await opPagina(page, '/volgende-stap', 'Uw volgende stap');
  await expect(page.getByRole('region', { name: 'Bereken later opnieuw' })).toBeVisible({
    timeout: 15_000,
  });
  await expectAccessible(page);
});
