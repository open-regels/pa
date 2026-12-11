// Screen 5 on the built site, with the preview's API. GET /prognoses/2026 asks the rule engine:
// with Operaton the page shows the forecast (or, in scenario `lh-ontbreekt`, NIET_BEREKENBAAR);
// without it the API answers 503 and the card shows its title and burgerActie (spec, "Shared
// states"). Each walkthrough reads which of the two the API gave and checks that one, so it passes
// with or without the local Operaton; it never starts or stops it. The last always checks the 503
// card, by answering GET /prognoses/2026 in the browser with the contract's 503 example, so that
// state is walked even while Operaton is running. Once CI runs the walkthroughs with an engine
// (Part 8), assert the forecast outright.
import { type Locator, type Page } from '@playwright/test';

import { expect, expectAccessible, test } from './support';

const TITEL = 'Uw belastingprognose';
const STAP = 'Stap 5 van 8: Belastingprognose';
const NIET_BESCHIKBAAR = 'De berekening is nu niet beschikbaar';
const LATER = 'Probeer het over een paar minuten opnieuw.';
const CAPTION = 'Opbouw van het verwachte saldo';
const BEKIJK = 'Bekijk berekening';
const VERGELIJK = 'Vergelijk wat u kunt doen';
const NAAR_VOLGENDE = 'Naar uw volgende stap';
const NIET_BEREKENEN = 'We kunnen uw belasting nu niet berekenen';
const SIGNAAL_3 =
  'De loonheffingskorting staat bij 3 instanties aan. Daardoor is er dit jaar te weinig ingehouden.';

/** The text of each cell of a table row, with Intl's no-break spaces as ordinary ones. */
const cellen = async (rij: Locator) =>
  (await rij.locator('th, td').allTextContents()).map((cel) => cel.replace(/\s+/g, ' ').trim());

async function controleerFout(page: Page) {
  const melding = page.getByRole('alert');
  await expect(melding).toContainText(NIET_BESCHIKBAAR);
  await expect(page.getByText(LATER)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Probeer opnieuw' })).toBeVisible();
  await expect(page.getByRole('link', { name: BEKIJK })).toHaveCount(0);
  await expect(page.getByRole('link', { name: NAAR_VOLGENDE })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Volgende stap', exact: true })).toHaveCount(0);
  await expect(page.getByRole('main')).not.toContainText('€');
  await expectAccessible(page);
}

/** Names in the run report which branch the walkthrough took (review, Task 29). */
function tak(beschrijving: string) {
  test.info().annotations.push({ type: 'tak', description: beschrijving });
}

async function controleerKop(page: Page) {
  await expect(page).toHaveURL('/prognose');
  await expect(page.getByRole('heading', { level: 1, name: TITEL })).toHaveAccessibleDescription(
    STAP
  );
}

test('see the forecast, or the 503 card without the rule engine', async ({ page }) => {
  // From screen 4 where it can go on; without the engine screen 4 shows its 503 card too.
  await page.goto('/inkomen');
  const verder = page.getByRole('link', { name: 'Naar uw belastingprognose' });
  await expect(verder.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (await verder.isVisible()) {
    await verder.click();
    await expect(page.getByRole('heading', { level: 1, name: TITEL })).toBeFocused();
  } else {
    await page.goto('/prognose');
  }
  await controleerKop(page);

  // The card waits for the API, which waits for Operaton (up to its own 10 s time limit).
  const tabel = page.getByRole('table', { name: CAPTION });
  await expect(tabel.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (!(await tabel.isVisible())) {
    tak('503: the rule engine was not reachable');
    await controleerFout(page);
    return;
  }
  tak('forecast from the rule engine');

  // Bram before he adds his lijfrente (spec, "Mock data"), as the rule engine computes it.
  const saldo = page.getByRole('region', { name: 'Geschat te betalen bij de jaarafrekening' });
  await expect(saldo).toBeVisible();
  expect((await saldo.locator('p').first().textContent())?.replace(/\s+/g, ' ')).toBe('€ 8.740,29');
  await expect(saldo.getByText('INDICATIEF', { exact: true })).toBeVisible();
  await expect(saldo.getByText('Indicatief: een schatting met onzekerheid.')).toBeVisible();
  await expect(page.getByText('Waarom is dit een schatting?')).toBeVisible();
  const rijen = await tabel.getByRole('row').all();
  const opbouw = await Promise.all(rijen.slice(1).map((rij) => cellen(rij)));
  expect(opbouw).toEqual([
    ['Verwachte belasting en premies', '€ 11.116,16'],
    ['Heffingskortingen', '− € 2.375,87'],
    ['Verwachte bijdrage Zvw', '€ 2.425,00'],
    ['Ingehouden loonheffing en Zvw', '− € 2.425,00'],
    ['Voorlopige aanslag betaald', '€ 0,00'],
    ['Verwacht saldo', '€ 8.740,29'],
  ]);
  // The column headers are for screen readers only (owner, Task 29).
  expect(await tabel.getByRole('columnheader').allTextContents()).toEqual(['Onderdeel', 'Bedrag']);
  await expect(page.getByText(SIGNAAL_3)).toBeVisible();
  await expectAccessible(page);

  const bekijk = page.getByRole('link', { name: BEKIJK });
  await expect(page.getByRole('link', { name: VERGELIJK })).toHaveAttribute('href', '/scenarios');
  await expect(page.getByRole('link', { name: 'Volgende stap', exact: true })).toHaveAttribute(
    'href',
    (await bekijk.getAttribute('href'))!
  );
  await bekijk.click();

  await expect(page).toHaveURL('/uitleg');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Uw belasting uitgelegd' })
  ).toBeFocused();
});

test('under NIET_BEREKENBAAR shows no amount, or the 503 card (lh-ontbreekt)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Scenario:' }).selectOption('lh-ontbreekt');
  await page.goto('/prognose');
  await controleerKop(page);

  const kaart = page.getByRole('heading', { level: 2, name: NIET_BEREKENEN });
  await expect(kaart.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (!(await kaart.isVisible())) {
    tak('503: the rule engine was not reachable');
    await controleerFout(page);
    return;
  }
  tak('NIET_BEREKENBAAR from the rule engine');

  await expect(page.getByText('NIET BEREKENBAAR', { exact: true })).toBeVisible();
  await expect(page.getByText('Wat ontbreekt er?')).toBeVisible();
  await expect(
    page.getByText('Metabo BV heeft niet doorgegeven hoeveel loonheffing is ingehouden.')
  ).toBeVisible();
  // Every action the API sends, each with its title (owner, Task 29).
  const doen = page.getByRole('region', { name: 'Wat kunt u doen?' });
  await expect(doen.getByRole('heading', { level: 2, name: 'Wat kunt u doen?' })).toBeVisible();
  expect(await doen.getByRole('heading', { level: 3 }).allTextContents()).toEqual([
    'Vraag de ontbrekende gegevens op',
    'Bereken later opnieuw',
  ]);
  await expect(
    doen
      .getByRole('region', { name: 'Vraag de ontbrekende gegevens op' })
      .getByText(
        'Vraag Metabo BV om een uitkeringsspecificatie. Daar staat op hoeveel loonheffing is ingehouden. Bereken daarna opnieuw.'
      )
  ).toBeVisible();
  await expect(
    doen
      .getByRole('region', { name: 'Bereken later opnieuw' })
      .getByText(
        'Nieuwe brongegevens kunnen uw prognose veranderen. Kom terug als u een nieuwe uitkeringsspecificatie krijgt.'
      )
  ).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('€');
  await expect(page.getByRole('table')).toHaveCount(0);
  // The same route as with a forecast, 5 → 6 → 7 → 8 (owner, one route).
  await expect(page.getByRole('link', { name: BEKIJK })).toHaveAttribute('href', '/uitleg');
  await expect(page.getByRole('link', { name: VERGELIJK })).toHaveAttribute('href', '/scenarios');
  await expect(page.getByRole('link', { name: NAAR_VOLGENDE })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Volgende stap', exact: true })).toHaveAttribute(
    'href',
    '/uitleg'
  );
  await expectAccessible(page);
});

test('shows the 503 card when the calculation is not available', async ({ page }) => {
  await page.route('**/api/v1/prognoses/2026', (route) =>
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
  await page.goto('/prognose');

  await controleerKop(page);
  await controleerFout(page);
});
