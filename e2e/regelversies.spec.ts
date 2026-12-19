// Screen 6c (design of 19 December 2026): from screen 6b to the versions of the rules, and Bram's
// forecast with the current version next to the fictional 2026.1, as the rule engine computes
// both. The difference in the Zvw contribution is the whole € 485,00: 4,85% of € 10.000.
import type { Page } from '@playwright/test';

import { voegLijfrenteToe } from './fixtures/lijfrente';
import {
  cellen,
  expect,
  expectAccessible,
  tabNaar,
  testMetRekenkern as test,
  volgendeStap,
} from './support';

const H1 = 'Versies van de rekenregels';
const KNOP = 'Vergelijk met de huidige versie';
const FICTIEF =
  'Versie 2026.1 is een fictief voorbeeld. Deze regels hebben nooit gegolden. Gebruik deze bedragen niet.';

const tabel = (page: Page) => page.getByRole('table', { name: 'Uw prognose met twee versies' });
const vergelijking = (page: Page) =>
  page.getByRole('heading', { level: 2, name: 'Vergelijking met versie 2026.1' });

/** Nothing of the page itself is wider than the screen, also not on a phone. */
async function verwachtPassend(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
}

test('compare the forecast with an earlier version of the rules, and go back', async ({ page }) => {
  await page.goto('/inkomsten');
  await voegLijfrenteToe(page);
  await page.goto('/uitleg/gegevens-en-regels');
  await page.getByRole('link', { name: H1 }).click();

  await expect(page).toHaveURL('/uitleg/regelversies');
  await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Versie 2026.2 (huidige versie)' })).toBeVisible();
  await expect(tabel(page)).toHaveCount(0);
  await verwachtPassend(page);
  await expectAccessible(page);

  await page.getByRole('region', { name: 'Versie 2026.1' }).getByRole('button').click();

  await expect(page).toHaveURL('/uitleg/regelversies?vergelijk=2026.1');
  await expect(vergelijking(page)).toBeFocused();
  await expect(tabel(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(FICTIEF)).toBeVisible();
  const rijen = await Promise.all((await tabel(page).getByRole('row').all()).map(cellen));
  expect(rijen[0]).toEqual(['Onderdeel', 'Versie 2026.2 (nu)', 'Versie 2026.1']);
  expect(rijen).toHaveLength(7);
  expect(rijen.filter(([, nu, toen]) => nu !== toen).slice(1)).toEqual([
    [expect.stringContaining('Zvw'), '€ 2.667,50', '€ 2.182,50'],
    [expect.any(String), '€ 10.635,49', '€ 10.150,49'],
  ]);
  await expect(volgendeStap(page)).toHaveCount(0);
  await verwachtPassend(page);
  await expectAccessible(page);

  // Back undoes the choice, and once more leads to screen 6b.
  await page.goBack();
  await expect(page).toHaveURL('/uitleg/regelversies');
  await expect(tabel(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL('/uitleg/gegevens-en-regels');
});

test('compare by keyboard only', async ({ page }) => {
  await page.goto('/uitleg/gegevens-en-regels');
  await tabNaar(page, page.getByRole('link', { name: H1 }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: H1 })).toBeFocused();

  await tabNaar(page, page.getByRole('button', { name: KNOP }));
  await page.keyboard.press('Enter');

  await expect(vergelijking(page)).toBeFocused();
  await expect(tabel(page)).toBeVisible({ timeout: 15_000 });
});

test('an old link to a version that is not published keeps the list', async ({ page }) => {
  await page.goto('/uitleg/regelversies?vergelijk=2025.9');

  await expect(page.getByText('Deze versie van de rekenregels kennen we niet')).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('button', { name: 'Probeer opnieuw' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: KNOP })).toBeVisible();
  await expectAccessible(page);
});
