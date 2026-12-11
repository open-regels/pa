// Screen 4 on the built site, with the preview's API, for Bram before he adds his lijfrente
// (spec, "Mock data": € 50.000, of which € 34.650 received and € 15.350 still expected).
// GET /prognoses/2026 asks the rule engine: with Operaton the page shows the forecast's income;
// without it the API answers 503 and the card shows its title and burgerActie (spec, "Shared
// states"). The first walkthrough reads which of the two the API gave and checks that one, so it
// passes with or without the local Operaton; it never starts or stops it. The second always
// checks the 503 card, by answering GET /prognoses/2026 in the browser with the contract's 503
// example, so that state is walked even while Operaton is running. Once CI runs the walkthroughs
// with an engine (Part 8), assert the forecast outright in the first.
import { type Locator, type Page } from '@playwright/test';

import { expect, expectAccessible, tak, test } from './support';

const TITEL = 'Uw verwachte inkomen';
const STAP = 'Stap 4 van 8: Jaarprognose';
const NIET_BESCHIKBAAR = 'De berekening is nu niet beschikbaar';
const LATER = 'Probeer het over een paar minuten opnieuw.';
const VERZAMELINKOMEN =
  'Uw verzamelinkomen over 2026 is naar verwachting € 50.000. Daarover berekenen we de heffingskortingen.';
const VERZAMELINKOMEN_UITLEG =
  'Uw verzamelinkomen is niet altijd gelijk aan uw bruto inkomen. Aftrekposten en inkomen uit sparen en beleggen tellen ook mee.';
const INFO =
  'Deze prognose hangt af van de peildatum, hoe actueel de bronnen zijn en wat er nog verandert in 2026.';

/** The text of each cell of a table row, with Intl's no-break spaces as ordinary ones. */
const cellen = async (rij: Locator) =>
  (await rij.locator('th, td').allTextContents()).map((cel) => cel.replace(/\s+/g, ' ').trim());

async function controleerFout(page: Page) {
  const melding = page.getByRole('alert');
  await expect(melding).toContainText(NIET_BESCHIKBAAR);
  await expect(page.getByText(LATER)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Probeer opnieuw' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Naar uw belastingprognose' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Volgende stap' })).toHaveCount(0);
  await expectAccessible(page);
}

test('see the expected income, or the 503 card without the rule engine', async ({ page }) => {
  await page.goto('/loonheffingskorting');
  await page.getByRole('link', { name: 'Klopt, ga verder' }).click({ timeout: 15_000 });

  await expect(page).toHaveURL('/inkomen');
  const kop = page.getByRole('heading', { level: 1, name: TITEL });
  await expect(kop).toBeFocused();
  await expect(kop).toHaveAccessibleDescription(STAP);

  // The card waits for the API, which waits for Operaton (up to its own 10 s time limit).
  const tabel = page.getByRole('table', { name: 'Inkomen per bron' });
  await expect(tabel.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (!(await tabel.isVisible())) {
    tak('503: the rule engine was not reachable');
    await controleerFout(page);
    return;
  }
  tak('income from the rule engine');

  await expect(page.getByText('Verwacht bruto inkomen heel 2026')).toBeVisible();
  const ontvangen = page.getByLabel('Al ontvangen (tot en met 31 augustus 2026)');
  await expect(ontvangen).toHaveAttribute('value', '34650');
  await expect(ontvangen).toHaveAttribute('max', '50000');
  const verwacht = page.getByLabel('Nog verwacht', { exact: true });
  await expect(verwacht).toHaveAttribute('value', '15350');
  await expect(verwacht).toHaveAttribute('max', '50000');
  expect(await cellen(tabel.locator('tfoot tr'))).toEqual([
    'Totaal',
    '€ 34.650',
    '€ 15.350',
    '€ 50.000',
  ]);
  expect(await cellen(tabel.getByRole('row', { name: /^AOW — SVB/ }))).toEqual([
    'AOW — SVB',
    '€ 8.300',
    '€ 3.700',
    '€ 12.000',
  ]);
  await expect(page.getByText(VERZAMELINKOMEN)).toBeVisible();
  await expect(page.getByText(INFO)).toBeVisible();
  await expectAccessible(page);

  const knop = page.getByRole('button', { name: 'Wat is het verzamelinkomen?' });
  await expect(page.getByText(VERZAMELINKOMEN_UITLEG)).toBeHidden();
  await knop.click();
  await expect(knop).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(VERZAMELINKOMEN_UITLEG)).toBeVisible();
  await expectAccessible(page);

  const verder = page.getByRole('link', { name: 'Naar uw belastingprognose' });
  await expect(page.getByRole('link', { name: 'Volgende stap' })).toHaveAttribute(
    'href',
    (await verder.getAttribute('href'))!
  );
  await verder.click();

  await expect(page).toHaveURL('/prognose');
  await expect(page.getByRole('heading', { level: 1, name: 'Uw belastingprognose' })).toBeFocused();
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
  await page.goto('/inkomen');

  await expect(page.getByRole('heading', { level: 1, name: TITEL })).toHaveAccessibleDescription(
    STAP
  );
  await controleerFout(page);
});
