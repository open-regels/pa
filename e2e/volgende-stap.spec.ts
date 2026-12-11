// Screen 8 on the built site, with the preview's API. GET /prognoses/2026 asks the rule engine:
// with Operaton the page shows the API's actions as cards (in scenario `lh-ontbreekt`, those of
// NIET_BEREKENBAAR); without it the API answers 503 and the card shows its title and burgerActie
// (spec, "Shared states"). Each walkthrough reads which of the two the API gave and checks that
// one, so it passes with or without the local Operaton; it never starts or stops it. The last
// always checks the 503 card, by answering GET /prognoses/2026 in the browser with the contract's
// 503 example. External links are checked by their address and name only, never followed. Once CI
// runs the walkthroughs with an engine (Part 8), assert the actions outright.
import { type Page } from '@playwright/test';

import { expect, expectAccessible, test } from './support';

const TITEL = 'Uw volgende stap';
const STAP = 'Stap 8 van 8: Vervolgstappen';
const NIET_BESCHIKBAAR = 'De berekening is nu niet beschikbaar';
const LATER = 'Probeer het over een paar minuten opnieuw.';
const SLOT = 'De Persoonlijke Assistent verandert zelf niets. U beslist wat u doet.';
const CONTROLEER = 'Controleer uw loonheffingskorting';
const OVERWEEG = 'Overweeg een voorlopige aanslag';
const BEREKEN_LATER = 'Bereken later opnieuw';
const VRAAG = 'Vraag de ontbrekende gegevens op';
const BEGIN = 'Terug naar het begin';
const EXTERN = '(externe website)';

/** Names in the run report which branch the walkthrough took (review, Task 29). */
function tak(beschrijving: string) {
  test.info().annotations.push({ type: 'tak', description: beschrijving });
}

const volgendeStap = (page: Page) => page.getByRole('link', { name: 'Volgende stap', exact: true });

async function controleerKop(page: Page) {
  await expect(page).toHaveURL('/volgende-stap');
  await expect(page.getByRole('heading', { level: 1, name: TITEL })).toHaveAccessibleDescription(
    STAP
  );
  await expect(page.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute(
    'href',
    '/scenarios'
  );
  await expect(page.getByText(SLOT)).toBeVisible();
}

async function controleerFout(page: Page) {
  await expect(page.getByRole('alert')).toContainText(NIET_BESCHIKBAAR);
  await expect(page.getByText(LATER)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Probeer opnieuw' })).toBeVisible();
  await expect(page.getByRole('region', { name: BEREKEN_LATER })).toHaveCount(0);
  await expect(volgendeStap(page)).toHaveCount(0);
  await expect(page.getByRole('main')).not.toContainText('€');
  await expectAccessible(page);
}

/** The H2 of every card in main, in order. */
const kaartTitels = (page: Page) =>
  page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents();

/** Every link in main to another website is marked as external and opens in the same tab. */
async function controleerExterneLinks(page: Page) {
  const links = page.getByRole('main').locator('a[href^="http"]');
  for (const link of await links.all()) {
    await expect(link).toHaveAccessibleName(/\s\(externe website\)$/);
    await expect(link).not.toHaveAttribute('target');
  }
}

async function controleerTerugNaarBegin(page: Page) {
  const kaart = page.getByRole('region', { name: BEREKEN_LATER });
  await expect(kaart.getByRole('link', { name: BEGIN, exact: true })).toHaveAttribute('href', '/');
}

test("Bram's next steps from screen 7, or the 503 card", async ({ page }) => {
  // From screen 7, where `Naar uw volgende stap` leads here; without the engine screen 7 shows
  // its 503 card and no such link.
  await page.goto('/scenarios');
  const verder = page.getByRole('link', { name: 'Naar uw volgende stap' });
  await expect(verder.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (await verder.isVisible()) {
    await verder.click();
    await expect(page.getByRole('heading', { level: 1, name: TITEL })).toBeFocused();
  } else {
    await page.goto('/volgende-stap');
  }
  await controleerKop(page);

  const kaart = page.getByRole('region', { name: BEREKEN_LATER });
  await expect(kaart.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (!(await kaart.isVisible())) {
    tak('503: the rule engine was not reachable');
    await controleerFout(page);
    return;
  }
  tak('actions from the rule engine');

  expect(await kaartTitels(page)).toEqual([CONTROLEER, OVERWEEG, BEREKEN_LATER]);
  await expect(
    page
      .getByRole('region', { name: CONTROLEER })
      .getByRole('link', { name: `Meer over de loonheffingskorting ${EXTERN}` })
  ).toHaveAttribute('href', /^https:\/\/www\.belastingdienst\.nl\//);
  await expect(
    page
      .getByRole('region', { name: OVERWEEG })
      .getByRole('link', { name: `Naar de Belastingdienst ${EXTERN}` })
  ).toHaveAttribute('href', /^https:\/\/www\.belastingdienst\.nl\//);
  await controleerExterneLinks(page);
  await controleerTerugNaarBegin(page);
  await expect(volgendeStap(page)).toHaveCount(0);
  await expectAccessible(page);

  // Back to the start, through the router.
  await page.getByRole('link', { name: BEGIN, exact: true }).click();
  await expect(page).toHaveURL('/');
});

test('under NIET_BEREKENBAAR shows what to do and no amount, or the 503 card (lh-ontbreekt)', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Scenario:' }).selectOption('lh-ontbreekt');
  await page.goto('/volgende-stap');
  await controleerKop(page);

  const kaart = page.getByRole('region', { name: BEREKEN_LATER });
  await expect(kaart.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (!(await kaart.isVisible())) {
    tak('503: the rule engine was not reachable');
    await controleerFout(page);
    return;
  }
  tak('NIET_BEREKENBAAR from the rule engine');

  expect(await kaartTitels(page)).toEqual([VRAAG, BEREKEN_LATER]);
  await expect(
    page
      .getByRole('region', { name: VRAAG })
      .getByText(
        'Vraag Metabo BV om een uitkeringsspecificatie. Daar staat op hoeveel loonheffing is ingehouden. Bereken daarna opnieuw.'
      )
  ).toBeVisible();
  await controleerTerugNaarBegin(page);
  await expect(page.getByRole('main')).not.toContainText('€');
  await expectAccessible(page);
});

test('shows the 503 card when the calculation is not available', async ({ page }) => {
  await page.route('**/api/v1/prognoses/2026*', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        type: 'about:blank',
        title: NIET_BESCHIKBAAR,
        status: 503,
        burgerActie: LATER,
      }),
    })
  );
  await page.goto('/volgende-stap');

  await controleerKop(page);
  await controleerFout(page);
});
