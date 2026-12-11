// One route for every status (owner's decision of 11 December 2026, one route): under
// NIET_BEREKENBAAR the step indicator walks 5 → 6 → 7 → 8 forward with `Volgende stap` and back
// with `Vorige stap`, as with a forecast, and screens 5 to 7 show no amount. On the built site with
// the preview's API, scenario `lh-ontbreekt`. Without the rule engine screen 5 shows its 503 card
// and no `Volgende stap`, so the walk cannot start: the test then checks that card and stops. It
// never starts or stops Operaton.
import { type Page } from '@playwright/test';

import { expect, expectAccessible, test } from './support';

const STAPPEN = [
  { pad: '/prognose', titel: 'Uw belastingprognose' },
  { pad: '/uitleg', titel: 'Uw belasting uitgelegd' },
  { pad: '/scenarios', titel: 'Wat gebeurt er als u uw situatie aanpast?' },
  { pad: '/volgende-stap', titel: 'Uw volgende stap' },
] as const;

/** Names in the run report which branch the walkthrough took (review, Task 29). */
function tak(beschrijving: string) {
  test.info().annotations.push({ type: 'tak', description: beschrijving });
}

const volgendeStap = (page: Page) => page.getByRole('link', { name: 'Volgende stap', exact: true });
const vorigeStap = (page: Page) => page.getByRole('link', { name: 'Vorige stap', exact: true });

async function opStap(page: Page, index: number) {
  const stap = STAPPEN[index]!;
  await expect(page).toHaveURL(stap.pad);
  await expect(page.getByRole('heading', { level: 1, name: stap.titel })).toBeVisible();
}

test('under NIET_BEREKENBAAR walks 5 → 6 → 7 → 8 and back, without amounts (lh-ontbreekt)', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Scenario:' }).selectOption('lh-ontbreekt');
  await page.goto('/prognose');
  await opStap(page, 0);

  const kaart = page.getByRole('heading', {
    level: 2,
    name: 'We kunnen uw belasting nu niet berekenen',
  });
  await expect(kaart.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  if (!(await kaart.isVisible())) {
    tak('503: the rule engine was not reachable');
    await expect(page.getByRole('alert')).toContainText('De berekening is nu niet beschikbaar');
    await expect(volgendeStap(page)).toHaveCount(0);
    await expectAccessible(page);
    return;
  }
  tak('NIET_BEREKENBAAR from the rule engine');

  // Forward with Volgende stap: each of 5, 6 and 7 waits for its data, shows no amount, and offers
  // the next step.
  for (let index = 0; index < 3; index += 1) {
    await expect(volgendeStap(page)).toHaveAttribute('href', STAPPEN[index + 1]!.pad, {
      timeout: 15_000,
    });
    await expect(page.getByRole('main')).not.toContainText('€');
    await expectAccessible(page);
    await volgendeStap(page).click();
    await opStap(page, index + 1);
  }

  // Step 8, the last: the API's actions, no amount and no next step (Task 32).
  await expect(page.getByRole('region', { name: 'Bereken later opnieuw' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('main')).not.toContainText('€');
  await expect(volgendeStap(page)).toHaveCount(0);
  await expectAccessible(page);

  // Back with Vorige stap, through every step.
  for (let index = 3; index > 0; index -= 1) {
    await expect(vorigeStap(page)).toHaveAttribute('href', STAPPEN[index - 1]!.pad);
    await vorigeStap(page).click();
    await opStap(page, index - 1);
  }
});
