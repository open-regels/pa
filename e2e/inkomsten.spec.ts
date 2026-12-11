// Screens 2 and 2b on the built site, with the preview's API: Bram's three sources, adding his
// lijfrente with the spec's walkthrough values, and confirming the list. GET and POST /inkomsten
// and the confirmation do not call the rule engine, so this walkthrough needs no Operaton. Each
// test runs in a new browser context, so a new sandbox session (spec D9) without earlier
// additions.
import { AANVULLEN, vulLijfrenteIn } from './fixtures/lijfrente';
import { expect, expectAccessible, test } from './support';

const TITEL = 'Deze inkomsten hebben we gevonden';

test('from the income sources, add the lijfrente and confirm the list', async ({ page }) => {
  await page.goto('/situatie');
  await page.getByRole('link', { name: 'Naar uw inkomsten' }).click({ timeout: 15_000 });

  await expect(page).toHaveURL('/inkomsten');
  const kop = page.getByRole('heading', { level: 1, name: TITEL });
  await expect(kop).toBeFocused();
  await expect(kop).toHaveAccessibleDescription('Stap 2 van 8: Inkomstenbronnen');
  const aow = page.getByRole('region', { name: 'AOW — SVB' });
  await expect(aow.getByText('Al ontvangen tot en met 31 augustus 2026: € 8.300')).toBeVisible();
  await expect(aow.getByText('ACTUEEL')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Pensioen — Metabo BV' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Pensioen — Recycle Steel BV' })).toBeVisible();
  await expect(page.getByText('Totaal bruto jaarinkomen')).toBeVisible();
  await expect(page.getByText('€ 50.000')).toBeVisible();
  await expectAccessible(page);

  await page
    .getByRole('region', { name: AANVULLEN })
    .getByRole('link', { name: 'Inkomsten toevoegen' })
    .click();

  await expect(page).toHaveURL('/inkomsten/toevoegen');
  await expect(page.getByRole('heading', { level: 1, name: 'Inkomsten toevoegen' })).toBeFocused();
  await expectAccessible(page);

  // A refused submit first: the API's messages at their fields and in the summary.
  await page.getByRole('button', { name: 'Toevoegen' }).click();
  const samenvatting = page.getByRole('alert');
  await expect(samenvatting.getByRole('link', { name: 'Vul het bruto bedrag in.' })).toBeVisible();
  await expect(page.getByLabel('Bruto bedrag over heel 2026')).toHaveAttribute(
    'aria-invalid',
    'true'
  );
  await expectAccessible(page);

  await vulLijfrenteIn(page);
  await page.getByRole('button', { name: 'Toevoegen' }).click();

  await expect(page).toHaveURL('/inkomsten');
  await expect(page.getByText('De lijfrente is toegevoegd.')).toBeVisible();
  const lijfrente = page.getByRole('region', { name: 'Lijfrente — Verzekeraar Zekerheid' });
  await expect(lijfrente.getByText('DOOR U OPGEGEVEN')).toBeVisible();
  await expect(lijfrente.getByText('€ 5.000')).toBeVisible();
  await expect(page.getByText('€ 55.000')).toBeVisible();
  await expect(page.getByRole('region', { name: AANVULLEN })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Inkomsten bevestigen' }).click();

  await expect(page).toHaveURL('/loonheffingskorting');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Controleer uw loonheffingskorting' })
  ).toBeFocused();

  // Back on screen 2, the list is confirmed.
  await page.goBack();
  await expect(page.getByText('U hebt bevestigd dat dit al uw inkomsten zijn.')).toBeVisible();
  // The alert showed once: Back does not bring it again.
  await expect(page.getByText('De lijfrente is toegevoegd.')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Verder' })).toHaveAttribute(
    'href',
    '/loonheffingskorting'
  );
  await expectAccessible(page);
});
