// The sandbox (spec, "The sandbox" and D9; Task 34): what a tab adds lives in the API's memory for
// that tab's session only. `Opnieuw beginnen` starts a new session, without the lijfrente; another
// browser context, and another tab of the same one, never see it. Screen 2 does not call the rule
// engine, so this walkthrough needs no Operaton.
import { type Page } from '@playwright/test';

import { LIJFRENTE_KAART, voegLijfrenteToe } from './fixtures/lijfrente';
import { bewaakCsp, controleerCsp, expect, expectAccessible, test } from './support';

const TITEL = 'Deze inkomsten hebben we gevonden';

/** Opens screen 2 and waits for Bram's three sources. */
async function inkomsten(page: Page) {
  await page.goto('/inkomsten');
  await expect(page.getByRole('heading', { level: 1, name: TITEL })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Pensioen — Recycle Steel BV' })).toBeVisible({
    timeout: 15_000,
  });
}

async function zonderLijfrente(page: Page) {
  await expect(page.getByRole('region', { name: LIJFRENTE_KAART })).toHaveCount(0);
  await expect(page.getByText('€ 50.000')).toBeVisible();
  await expect(page.getByText('€ 55.000')).toHaveCount(0);
}

test('the lijfrente stays in its own session and is gone after Opnieuw beginnen', async ({
  page,
  browser,
  context,
}) => {
  await inkomsten(page);
  await voegLijfrenteToe(page);
  await expect(page.getByRole('region', { name: LIJFRENTE_KAART })).toBeVisible();
  await expect(page.getByText('€ 55.000')).toBeVisible();

  // Another browser context: a new session, without the first one's lijfrente.
  const anderContext = await browser.newContext();
  try {
    const ander = await anderContext.newPage();
    const bewaking = await bewaakCsp(ander);
    await inkomsten(ander);
    await zonderLijfrente(ander);
    await expectAccessible(ander);
    controleerCsp(bewaking);
  } finally {
    await anderContext.close();
  }

  // Another tab of the same context: the session is per tab (sessionStorage), so neither.
  const tab = await context.newPage();
  const bewakingTab = await bewaakCsp(tab);
  await inkomsten(tab);
  await zonderLijfrente(tab);
  controleerCsp(bewakingTab);
  await tab.close();

  // The first tab still has it, after a reload too.
  await page.reload();
  await expect(page.getByRole('region', { name: LIJFRENTE_KAART })).toBeVisible({
    timeout: 15_000,
  });

  // Opnieuw beginnen: a new session, back to the start, and the lijfrente is gone.
  await page.getByRole('button', { name: 'Opnieuw beginnen' }).click();
  await expect(page).toHaveURL('/');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Krijg inzicht in uw belasting over 2026' })
  ).toBeVisible();
  await inkomsten(page);
  await zonderLijfrente(page);
  await expectAccessible(page);
});
