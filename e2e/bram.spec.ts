// Bram's walkthrough (Task 34): from the start page through every screen, as the spec's
// "Testing and verification" names it. He adds his lijfrente with the spec's walkthrough values,
// confirms his income, answers nothing on screen 3, sees the forecast `€ 10.635,49` and
// INDICATIEF on screen 5 (spec, "Mock data"), reads the explanation and the trace, chooses Metabo
// BV in scenario B and sees B change, and ends on screen 8. Axe runs on every screen; the CSP
// check (support.ts) watches the whole walk. The figures are the rule engine's, so without the
// local Operaton the walk is skipped with the reason, never passed on the 503 card.
import { type Page } from '@playwright/test';

import { LIJFRENTE_KAART, TOEGEVOEGD, voegLijfrenteToe } from './fixtures/lijfrente';
import { cellen, expect, expectAccessible, gewoon, testMetRekenkern as test } from './support';

/** Goes on with a forward button and checks that the next screen's H1 takes focus. */
async function verder(page: Page, knop: string, pad: string | RegExp, titel: string) {
  await page.getByRole('link', { name: knop, exact: true }).click({ timeout: 15_000 });
  await expect(page).toHaveURL(pad);
  await expect(page.getByRole('heading', { level: 1, name: titel })).toBeFocused();
}

const SIGNAAL_3 =
  'Aandachtspunt: de loonheffingskorting staat bij 3 instanties aan. Dat mag maar bij één instantie. Daardoor wordt er waarschijnlijk te weinig belasting ingehouden.';
const KAART_B = 'B — Korting bij één instantie';

/** B's result: its paragraphs after the form, joined by a space. */
const uitkomstB = async (page: Page) =>
  (
    await page
      .getByRole('region', { name: KAART_B })
      .locator('[aria-live="polite"] p')
      .allTextContents()
  )
    .map(gewoon)
    .join(' ');

test("Bram's walk from the start page to his next step, with the lijfrente", async ({
  page,
  cspBewaking,
}) => {
  // Fifteen screens, each waiting for the API and the rule engine.
  test.setTimeout(120_000);
  // 1a. The preview serves the deployed CSP header with the document (support.ts checks every
  // document the walk loads; this one is checked here as well, so the walk cannot pass without).
  const start = await page.goto('/');
  expect(start?.headers()['content-security-policy']).toContain("style-src 'self'");
  await expect(
    page.getByRole('heading', { level: 1, name: 'Krijg inzicht in uw belasting over 2026' })
  ).toBeVisible();
  await expectAccessible(page);

  // 1b.
  await verder(page, 'Start mijn overzicht', '/situatie', 'Uw persoonlijke situatie');
  await expect(page.getByText('12 mei 1958')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Ja, sinds 12 mei 2025')).toBeVisible();
  await expect(
    page.getByText(
      'U valt binnen deze berekening. U woont in Nederland en u hebt inkomsten uit AOW, pensioen of lijfrente.'
    )
  ).toBeVisible();
  await expectAccessible(page);

  // 2 and 2b: the lijfrente with the walkthrough values.
  await verder(page, 'Naar uw inkomsten', '/inkomsten', 'Deze inkomsten hebben we gevonden');
  await expect(page.getByText('€ 50.000')).toBeVisible();
  await expectAccessible(page);
  await voegLijfrenteToe(page, expectAccessible);
  await expect(page.getByText(TOEGEVOEGD)).toBeVisible();
  const lijfrente = page.getByRole('region', { name: LIJFRENTE_KAART });
  await expect(lijfrente.getByText('DOOR U OPGEGEVEN')).toBeVisible();
  await expect(page.getByText('€ 55.000')).toBeVisible();
  await expectAccessible(page);

  // 3: confirmed, and nothing answered.
  await page.getByRole('button', { name: 'Inkomsten bevestigen' }).click();
  await expect(page).toHaveURL('/loonheffingskorting');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Controleer uw loonheffingskorting' })
  ).toBeFocused();
  await expect(page.getByText(SIGNAAL_3)).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole('region', { name: 'Verzekeraar Zekerheid — Lijfrente' }).getByText('NEE')
  ).toBeVisible();
  await expectAccessible(page);

  // 4: € 55.000, of which € 38.000 received and € 17.000 still expected (spec 4).
  await verder(page, 'Klopt, ga verder', '/inkomen', 'Uw verwachte inkomen');
  const inkomen = page.getByRole('table', { name: 'Inkomen per bron' });
  await expect(inkomen).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel('Al ontvangen (tot en met 31 augustus 2026)')).toHaveAttribute(
    'value',
    '38000'
  );
  await expect(page.getByLabel('Nog verwacht', { exact: true })).toHaveAttribute('max', '55000');
  expect(await cellen(inkomen.locator('tfoot tr'))).toEqual([
    'Totaal',
    '€ 38.000',
    '€ 17.000',
    '€ 55.000',
  ]);
  await expect(
    page.getByText(
      'Uw verzamelinkomen over 2026 is naar verwachting € 55.000. Daarover berekenen we de heffingskortingen.'
    )
  ).toBeVisible();
  await expectAccessible(page);

  // 5: € 10.635,49, INDICATIEF, both reasons and the breakdown (spec 5).
  await verder(page, 'Naar uw belastingprognose', '/prognose', 'Uw belastingprognose');
  const saldo = page.getByRole('region', { name: 'Geschat te betalen bij de jaarafrekening' });
  await expect(saldo).toBeVisible({ timeout: 15_000 });
  expect(gewoon(await saldo.locator('p').first().textContent())).toBe('€ 10.635,49');
  await expect(saldo.getByText('INDICATIEF', { exact: true })).toBeVisible();
  await expect(saldo.getByText('Indicatief: een schatting met onzekerheid.')).toBeVisible();
  await expect(
    page.getByText('De bedragen en percentages voor 2026 moet de Belastingdienst nog bevestigen.')
  ).toBeVisible();
  await expect(
    page.getByText('U hebt de lijfrente zelf opgegeven. Die gegevens komen niet van de uitvoerder.')
  ).toBeVisible();
  const opbouw = page.getByRole('table', { name: 'Opbouw van het verwachte saldo' });
  const rijen = await opbouw.getByRole('row').all();
  expect(await Promise.all(rijen.slice(1).map((rij) => cellen(rij)))).toEqual([
    ['Verwachte belasting en premies', '€ 12.994,16'],
    ['Heffingskortingen', '− € 1.466,12'],
    ['Verwachte bijdrage Zvw', '€ 2.667,50'],
    ['Ingehouden loonheffing en Zvw', '− € 3.560,05'],
    ['Voorlopige aanslag betaald', '€ 0,00'],
    ['Verwacht saldo', '€ 10.635,49'],
  ]);
  await expect(
    page.getByText(
      'De loonheffingskorting staat bij 3 instanties aan. Daardoor is er dit jaar te weinig ingehouden.'
    )
  ).toBeVisible();
  await expectAccessible(page);

  // 6: the four steps with Bram's figures (spec 6).
  await verder(page, 'Bekijk berekening', '/uitleg', 'Uw belasting uitgelegd');
  const stappen = page.getByRole('main').locator('ol > li');
  await expect(stappen).toHaveCount(4, { timeout: 15_000 });
  expect((await stappen.locator('p').allTextContents()).map(gewoon)).toEqual([
    'De berekening kijkt naar al uw inkomsten samen: € 55.000 in 2026. Elke instantie ziet alleen haar eigen uitkering.',
    'Over de eerste € 38.883 betaalt u 17,85%. Over wat u daarboven verdient betaalt u 37,56%. Elke instantie rekent alleen met het lage tarief, omdat zij uw andere inkomsten niet ziet.',
    'Hoe hoger uw inkomen, hoe minder korting u krijgt. Uw algemene heffingskorting is € 748,82 en uw ouderenkorting € 717,30. De instanties gaan uit van de volle korting.',
    'Wat de instanties al hebben ingehouden, trekken we af van wat u moet betalen. Dat is € 3.560,05.',
  ]);
  await expectAccessible(page);

  // 6b: the trace, with the lijfrente as the citizen gave it.
  await verder(
    page,
    'Gebruikte gegevens en regels',
    '/uitleg/gegevens-en-regels',
    'Gebruikte gegevens en regels'
  );
  const gegevens = page.getByRole('table', { name: 'Gebruikte gegevens' });
  await expect(gegevens).toBeVisible({ timeout: 15_000 });
  await expect(gegevens.getByText('Door u opgegeven').first()).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Berekening' }).getByText('INDICATIEF')
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Vorige stap', exact: true }).click();
  await expect(page).toHaveURL('/uitleg');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Uw belasting uitgelegd' })
  ).toBeFocused();

  // 7: A, B with SVB (the API's default), C; then Metabo BV in B (spec, "Mock data", B and C).
  await verder(
    page,
    'Vergelijk wat u kunt doen',
    '/scenarios',
    'Wat gebeurt er als u uw situatie aanpast?'
  );
  const a = page.getByRole('region', { name: 'A — Huidige situatie' });
  await expect(a.getByText('Te betalen bij de jaarafrekening: € 10.635,49')).toBeVisible({
    timeout: 15_000,
  });
  const groep = page.getByRole('group', { name: 'Bij welke instantie houdt u de korting?' });
  await expect(groep.getByRole('radio', { name: 'SVB' })).toBeChecked();
  const metSvb = await uitkomstB(page);
  expect(metSvb).toBe(
    'Vanaf september wordt er per maand € 519,88 meer ingehouden. Te betalen bij de jaarafrekening: € 8.555,97'
  );
  const c = page.getByRole('region', { name: 'C — Voorlopige aanslag' });
  await expect(
    c.getByText(
      'Voorlopige aanslag: € 10.635,49, in 4 termijnen van ongeveer € 2.658,87 (september tot en met december).'
    )
  ).toBeVisible();
  await expect(c.getByText('Te betalen bij de jaarafrekening: ongeveer € 0,00.')).toBeVisible();
  await expectAccessible(page);

  await groep.getByRole('radio', { name: 'Metabo BV' }).check();
  await page.getByRole('button', { name: 'Bereken opnieuw' }).click();
  await expect(page).toHaveURL(/\/scenarios\?instantie=b-[0-9a-z]{4}$/);
  await expect
    .poll(() => uitkomstB(page), { timeout: 15_000 })
    .toMatch(/^Vanaf september .* Te betalen bij de jaarafrekening: € [\d.]+,\d\d$/);
  expect(await uitkomstB(page)).not.toBe(metSvb);
  // A and C do not depend on the choice (Task 31 ruling).
  await expect(a.getByText('Te betalen bij de jaarafrekening: € 10.635,49')).toBeVisible();
  await expectAccessible(page);

  // 8: Bram's three actions (spec 8), and the end of the route.
  await verder(page, 'Naar uw volgende stap', '/volgende-stap', 'Uw volgende stap');
  const kaarten = page.getByRole('main').getByRole('heading', { level: 2 });
  await expect(kaarten).toHaveText(
    [
      'Controleer uw loonheffingskorting',
      'Overweeg een voorlopige aanslag',
      'Bereken later opnieuw',
    ],
    { timeout: 15_000 }
  );
  await expect(
    page.getByText(
      'Uw loonheffingskorting staat bij SVB, Metabo BV en Recycle Steel BV aan. Laat hem alleen bij één instantie aanstaan. Neem contact op met de andere instanties en vraag of zij de korting uitzetten.'
    )
  ).toBeVisible();
  await expect(
    page.getByText('De Persoonlijke Assistent verandert zelf niets. U beslist wat u doet.')
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Volgende stap', exact: true })).toHaveCount(0);
  await expectAccessible(page);

  // The whole walk was one document under the CSP: the router did every navigation.
  expect(cspBewaking.documenten).toHaveLength(1);
});
