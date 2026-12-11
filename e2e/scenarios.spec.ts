// Screen 7 on the built site, with the preview's API. GET /prognoses/2026?instantie=… asks the
// rule engine: with Operaton the page shows scenarios A, B and C, and choosing another payer for B
// puts it in the URL and gives B the engine's new amounts; without it the API answers 503 and the
// card shows its title and burgerActie (spec, "Shared states"). Each walkthrough reads which of the
// two the API gave and checks that one, so it passes with or without the local Operaton; it never
// starts or stops it. The last always checks the 503 card, by answering GET /prognoses/2026 in the
// browser with the contract's 503 example. Once CI runs the walkthroughs with an engine (Part 8),
// assert the scenarios outright.
import { type Page } from '@playwright/test';

import { expect, expectAccessible, test } from './support';

const TITEL = 'Wat gebeurt er als u uw situatie aanpast?';
const STAP = "Stap 7 van 8: Scenario's";
const NIET_BESCHIKBAAR = 'De berekening is nu niet beschikbaar';
const LATER = 'Probeer het over een paar minuten opnieuw.';
const KAART_A = 'A — Huidige situatie';
const KAART_B = 'B — Korting bij één instantie';
const KAART_C = 'C — Voorlopige aanslag';
const VRAAG = 'Bij welke instantie houdt u de korting?';
const BEREKEN = 'Bereken opnieuw';
const NAAR_VOLGENDE = 'Naar uw volgende stap';

/** Text with Intl's no-break spaces as ordinary ones. */
const gewoon = (tekst: string | null) => (tekst ?? '').replace(/\s+/g, ' ').trim();

/** Names in the run report which branch the walkthrough took (review, Task 29). */
function tak(beschrijving: string) {
  test.info().annotations.push({ type: 'tak', description: beschrijving });
}

async function controleerKop(page: Page) {
  await expect(page.getByRole('heading', { level: 1, name: TITEL })).toHaveAccessibleDescription(
    STAP
  );
}

async function controleerFout(page: Page) {
  await expect(page.getByRole('alert')).toContainText(NIET_BESCHIKBAAR);
  await expect(page.getByText(LATER)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Probeer opnieuw' })).toBeVisible();
  await expect(page.getByRole('link', { name: NAAR_VOLGENDE })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Volgende stap', exact: true })).toHaveCount(0);
  await expect(page.getByRole('main')).not.toContainText('€');
  await expectAccessible(page);
}

/** B's result: every paragraph after the form, as one line. */
const uitkomstB = async (page: Page) =>
  gewoon(
    await page.getByRole('region', { name: KAART_B }).locator('[aria-live="polite"]').textContent()
  );

test('compare the scenarios and choose another payer for B, or the 503 card', async ({ page }) => {
  // From screen 6, where `Vergelijk wat u kunt doen` leads here; without the engine screen 6
  // shows its 503 card too.
  await page.goto('/uitleg');
  const verder = page.getByRole('link', { name: 'Vergelijk wat u kunt doen' });
  await expect(verder.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (await verder.isVisible()) {
    await verder.click();
    await expect(page.getByRole('heading', { level: 1, name: TITEL })).toBeFocused();
  } else {
    await page.goto('/scenarios');
  }
  await expect(page).toHaveURL('/scenarios');
  await controleerKop(page);
  await expect(page.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/uitleg');

  const groep = page.getByRole('group', { name: VRAAG });
  await expect(groep.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (!(await groep.isVisible())) {
    tak('503: the rule engine was not reachable');
    await controleerFout(page);
    return;
  }
  tak('scenarios from the rule engine');

  for (const [naam, label] of [
    [KAART_A, 'REFERENTIE'],
    [KAART_B, 'SIMULATIE'],
    [KAART_C, 'SIMULATIE'],
  ] as const) {
    await expect(
      page.getByRole('region', { name: naam }).getByText(label, { exact: true })
    ).toBeVisible();
  }
  await expect(
    page.getByRole('region', { name: KAART_C }).getByText(/in 4 termijnen van ongeveer €/)
  ).toBeVisible();
  await expect(page.getByText(/Uw belasting over 2026 blijft in alle scenario's €/)).toBeVisible();
  // The API's default is checked when the URL names no payer.
  await expect(groep.getByRole('radio', { name: 'SVB' })).toBeChecked();
  const voor = await uitkomstB(page);
  expect(voor).toContain('Te betalen bij de jaarafrekening: €');
  await expectAccessible(page);

  await groep.getByRole('radio', { name: 'Metabo BV' }).check();
  await page.getByRole('button', { name: BEREKEN }).click();

  await expect(page).toHaveURL(/\/scenarios\?instantie=b-[0-9a-z]{4}$/);
  await expect(page.getByRole('heading', { level: 1, name: TITEL })).toBeVisible();
  await expect(groep.getByRole('radio', { name: 'Metabo BV' })).toBeChecked();
  // B's amounts are the engine's for Metabo BV: they differ from SVB's.
  await expect
    .poll(() => uitkomstB(page), { timeout: 15_000 })
    .toMatch(/Te betalen bij de jaarafrekening: €/);
  expect(await uitkomstB(page)).not.toBe(voor);
  await expect(page.getByRole('button', { name: BEREKEN })).toBeFocused();
  await expectAccessible(page);

  // The choice survives a reload: it is in the URL.
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Metabo BV' })).toBeChecked({ timeout: 15_000 });

  const knop = page.getByRole('link', { name: NAAR_VOLGENDE });
  await expect(knop).toHaveAttribute('href', '/volgende-stap');
  await expect(page.getByRole('link', { name: 'Volgende stap', exact: true })).toHaveAttribute(
    'href',
    '/volgende-stap'
  );
  await knop.click();
  await expect(page).toHaveURL('/volgende-stap');
});

test("an unknown instantie shows the API's 404 in B only, or the 503 card", async ({ page }) => {
  await page.goto('/scenarios?instantie=b-zzzz');
  await controleerKop(page);

  const kaart = page.getByRole('region', { name: KAART_A });
  await expect(kaart.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (!(await kaart.isVisible())) {
    tak('503: the rule engine was not reachable');
    await controleerFout(page);
    return;
  }
  tak('frame from the rule engine, B refused by the API');

  const b = page.getByRole('region', { name: KAART_B });
  await expect(b.getByText('Niet gevonden')).toBeVisible();
  await expect(b.getByText('Ga terug en probeer het opnieuw.')).toBeVisible();
  await expect(b.getByRole('button', { name: 'Probeer opnieuw' })).toHaveCount(0);
  await expect(b.getByRole('radio', { name: 'SVB' })).toBeChecked();
  await expect(kaart.getByText(/Te betalen bij de jaarafrekening: €/)).toBeVisible();
  await expectAccessible(page);

  await b.getByRole('button', { name: BEREKEN }).click();
  await expect(page).toHaveURL(/\/scenarios\?instantie=b-[0-9a-z]{4}$/);
  await expect
    .poll(() => uitkomstB(page), { timeout: 15_000 })
    .toMatch(/Te betalen bij de jaarafrekening: €/);
});

test('under NIET_BEREKENBAAR shows no amount, or the 503 card (lh-ontbreekt)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Scenario:' }).selectOption('lh-ontbreekt');
  await page.goto('/scenarios');
  await controleerKop(page);

  const kaart = page.getByRole('region', { name: KAART_A });
  await expect(kaart.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (!(await kaart.isVisible())) {
    tak('503: the rule engine was not reachable');
    await controleerFout(page);
    return;
  }
  tak('NIET_BEREKENBAAR from the rule engine');

  await expect(page.getByRole('region', { name: KAART_B })).toBeVisible();
  await expect(page.getByRole('region', { name: KAART_C })).toBeVisible();
  await expect(page.getByText('Wat ontbreekt er?')).toBeVisible();
  await expect(
    page.getByText('Metabo BV heeft niet doorgegeven hoeveel loonheffing is ingehouden.')
  ).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('€');
  await expect(page.getByRole('group', { name: VRAAG })).toHaveCount(0);
  await expect(page.getByRole('link', { name: NAAR_VOLGENDE })).toHaveAttribute(
    'href',
    '/volgende-stap'
  );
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
  await page.goto('/scenarios?instantie=b-7m2x');

  await controleerKop(page);
  await controleerFout(page);
});
