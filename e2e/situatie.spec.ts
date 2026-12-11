// Screens 1a and 1b on the built site, with the preview's API. GET /situatie asks the rule engine
// only for the F01 and F02 texts: without Operaton the API answers with the person data and
// `Deze uitleg is nu niet beschikbaar.` (spec, "Shared states"), so this walkthrough passes with
// either and needs no Operaton.
import { expect, expectAccessible, test } from './support';

const F01 =
  'U valt binnen deze berekening. U woont in Nederland en u hebt inkomsten uit AOW, pensioen of lijfrente.';
const NIET_BESCHIKBAAR = 'Deze uitleg is nu niet beschikbaar.';

test('from the start page to the personal situation', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Krijg inzicht in uw belasting over 2026' })
  ).toBeVisible();

  await page.getByRole('link', { name: 'Start mijn overzicht' }).click();

  await expect(page).toHaveURL('/situatie');
  const kop = page.getByRole('heading', { level: 1, name: 'Uw persoonlijke situatie' });
  await expect(kop).toBeFocused();
  await expect(kop).toHaveAccessibleDescription('Stap 1 van 8: Persoonlijke situatie');
  // The card waits for the API, which waits for Operaton (up to its own 10 s time limit, then the
  // fallback). A cold engine took over Playwright's 5 s default once; the front end allows 15 s.
  await expect(page.getByText('12 mei 1958')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Ja, sinds 12 mei 2025')).toBeVisible();
  const uitleg = page.getByRole('region', { name: 'Wat betekent dit voor de berekening?' });
  await expect(uitleg.getByText(new RegExp(`^(${F01}|${NIET_BESCHIKBAAR})$`))).toBeVisible();
  await expect(page.getByRole('link', { name: 'Naar uw inkomsten' })).toHaveAttribute(
    'href',
    '/inkomsten'
  );
  await expectAccessible(page);
});
