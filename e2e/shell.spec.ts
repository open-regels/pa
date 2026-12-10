// The PA shell on the built site, under the deployed CSP. The start page needs no Operaton.
import { expect, expectAccessible, test } from './support';

const START = 'Krijg inzicht in uw belasting over 2026';

test('the start page loads accessibly, with the test band', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: START })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Proefomgeving' })).toBeVisible();
  await expectAccessible(page);
});

test('the scenario switch is in the band', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('combobox', { name: 'Scenario:' })).toBeVisible();
});

test('Opnieuw beginnen starts a new session and returns to the start', async ({ page }) => {
  await page.goto('/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Mijn account' })).toBeVisible();
  await expectAccessible(page);
  const sessie = () => page.evaluate(() => sessionStorage.getItem('pa-sessie'));
  const voor = await sessie();

  await page.getByRole('button', { name: 'Opnieuw beginnen' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1, name: START })).toBeVisible();
  const na = await sessie();
  expect(na).toBeTruthy();
  expect(na).not.toEqual(voor);
});

// Run only in the `zonder-scenarios` project, on the build without VITE_SCENARIOS, as the
// stable release is built.
test(
  'a build without VITE_SCENARIOS has no scenario switch',
  { tag: '@zonder-scenarios' },
  async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: START })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Opnieuw beginnen' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Scenario:' })).toHaveCount(0);
    await expectAccessible(page);
  }
);
