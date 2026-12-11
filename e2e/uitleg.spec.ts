// Screens 6 and 6b on the built site, with the preview's API. GET /prognoses/2026 asks the rule
// engine: with Operaton screen 6 shows the four steps and 6b the trace (or, in scenario
// `lh-ontbreekt`, both without calculated amounts); without it the API answers 503 and the card
// shows its title and burgerActie (spec, "Shared states"). Each walkthrough reads which of the two
// the API gave and checks that one, so it passes with or without the local Operaton; it never
// starts or stops it. The last always checks the 503 card on both screens, by answering
// GET /prognoses/2026 in the browser with the contract's 503 example. Once CI runs the
// walkthroughs with an engine (Part 8), assert the steps and the trace outright.
import { type Locator, type Page } from '@playwright/test';

import { expect, expectAccessible, test } from './support';

const UITLEG = 'Uw belasting uitgelegd';
const GEGEVENS_EN_REGELS = 'Gebruikte gegevens en regels';
const STAP = 'Stap 6 van 8: Uitleg berekening';
const NIET_BESCHIKBAAR = 'De berekening is nu niet beschikbaar';
const LATER = 'Probeer het over een paar minuten opnieuw.';
const GEGEVENS = 'Gebruikte gegevens';
const REGELS = 'Toegepaste regels';
const PARAMETERS = 'Gebruikte bedragen en percentages';
const BOX1 = 'Belastingdienst, Box 1';
const VERGELIJK = 'Vergelijk wat u kunt doen';
const NAAR_VOLGENDE = 'Naar uw volgende stap';

const TITELS = [
  '1. Inkomsten worden samengevoegd',
  '2. Tarieven werken over het totaal',
  '3. Heffingskortingen kunnen afnemen',
  '4. Voorheffingen worden verrekend',
];

/** Text with Intl's no-break spaces as ordinary ones. */
const gewoon = (tekst: string | null) => (tekst ?? '').replace(/\s+/g, ' ').trim();

/** Names in the run report which branch the walkthrough took (review, Task 29). */
function tak(beschrijving: string) {
  test.info().annotations.push({ type: 'tak', description: beschrijving });
}

async function controleerKop(page: Page, pad: string, titel: string) {
  await expect(page).toHaveURL(pad);
  await expect(page.getByRole('heading', { level: 1, name: titel })).toHaveAccessibleDescription(
    STAP
  );
}

const volgendeStap = (page: Page) => page.getByRole('link', { name: 'Volgende stap', exact: true });

/**
 * Screen 6's buttons (owner's decision of 11 December 2026, Task 30): into 6b, and on as screen 5
 * (`verder`, to `naar`), with Volgende stap to the same address.
 */
async function controleerKnoppen(page: Page, verder: string, naar: string, niet: string) {
  await expect(page.getByRole('link', { name: GEGEVENS_EN_REGELS })).toHaveAttribute(
    'href',
    '/uitleg/gegevens-en-regels'
  );
  await expect(page.getByRole('link', { name: verder })).toHaveAttribute('href', naar);
  await expect(page.getByRole('link', { name: niet })).toHaveCount(0);
  await expect(volgendeStap(page)).toHaveAttribute('href', naar);
}

async function controleerFout(page: Page) {
  await expect(page.getByRole('alert')).toContainText(NIET_BESCHIKBAAR);
  await expect(page.getByText(LATER)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Probeer opnieuw' })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('€');
  await expectAccessible(page);
}

/** The steps of screen 6: each item's heading and its text. */
async function stappen(page: Page) {
  const lijst = page.getByRole('main').locator('ol');
  const items = await lijst.getByRole('listitem').all();
  return Promise.all(
    items.map(async (item) => [
      gewoon(await item.getByRole('heading', { level: 2 }).textContent()),
      gewoon(await item.locator('p').textContent()),
    ])
  );
}

/** The data list's rows, as label and value. */
async function berekening(page: Page) {
  const kaart = page.getByRole('region', { name: 'Berekening' });
  const labels = await kaart.locator('dt').allTextContents();
  const waarden = (await kaart.locator('dd').allTextContents()).map(gewoon);
  return labels.map((label, index) => [label, waarden[index]]);
}

const kolommen = (tabel: Locator) => tabel.getByRole('columnheader').allTextContents();
const regelcodes = (tabel: Locator) => tabel.getByRole('rowheader').allTextContents();

/** Waits for screen 6's steps or its error card; true when the steps came. */
async function wachtOpStappen(page: Page) {
  const lijst = page.getByRole('main').locator('ol');
  await expect(lijst.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  return lijst.isVisible();
}

async function wachtOpSpoor(page: Page) {
  const tabel = page.getByRole('table', { name: GEGEVENS });
  await expect(tabel.or(page.getByRole('alert'))).toBeVisible({ timeout: 15_000 });
  return tabel.isVisible();
}

test('see the explanation and the trace, or the 503 card without the rule engine', async ({
  page,
}) => {
  await page.goto('/uitleg');
  await controleerKop(page, '/uitleg', UITLEG);
  await expect(page.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute(
    'href',
    '/prognose'
  );

  if (!(await wachtOpStappen(page))) {
    tak('503: the rule engine was not reachable');
    await controleerFout(page);
    return;
  }
  tak('explanation and trace from the rule engine');

  // Bram before he adds his lijfrente (spec, "Mock data"), as the rule engine computes it: the
  // texts are the API's, with the decision's amounts.
  const gelezen = await stappen(page);
  expect(gelezen.map(([titel]) => titel)).toEqual(TITELS);
  expect(gelezen.map(([, tekst]) => tekst)).toEqual([
    'De berekening kijkt naar al uw inkomsten samen: € 50.000 in 2026. Elke instantie ziet alleen haar eigen uitkering.',
    'Over de eerste € 38.883 betaalt u 17,85%. Over wat u daarboven verdient betaalt u 37,56%. Elke instantie rekent alleen met het lage tarief, omdat zij uw andere inkomsten niet ziet.',
    expect.stringMatching(
      /^Hoe hoger uw inkomen, hoe minder korting u krijgt\. Uw algemene heffingskorting is € [\d.]+,\d\d en uw ouderenkorting € [\d.]+,\d\d\. De instanties gaan uit van de volle korting\.$/
    ),
    'Wat de instanties al hebben ingehouden, trekken we af van wat u moet betalen. Dat is € 2.425,00.',
  ]);
  await expectAccessible(page);

  await controleerKnoppen(page, VERGELIJK, '/scenarios', NAAR_VOLGENDE);
  await page.getByRole('link', { name: GEGEVENS_EN_REGELS }).click();
  await expect(page.getByRole('heading', { level: 1, name: GEGEVENS_EN_REGELS })).toBeFocused();
  await controleerKop(page, '/uitleg/gegevens-en-regels', GEGEVENS_EN_REGELS);
  await expect(
    page.getByText(
      'Hier ziet u precies welke gegevens en regels we hebben gebruikt. Met dezelfde gegevens en regels komt er altijd hetzelfde uit.'
    )
  ).toBeVisible();
  expect(await wachtOpSpoor(page)).toBe(true);
  // On a desktop every table fits its card: none scrolls sideways (owner's visual check: the
  // parameters' long names once kept that table wider than its card).
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    for (const naam of [GEGEVENS, REGELS, PARAMETERS]) {
      const tabel = page.getByRole('table', { name: naam });
      const scrollt = await tabel.evaluate((t) => {
        const omhulsel = t.parentElement;
        return omhulsel !== null && omhulsel.scrollWidth > omhulsel.clientWidth;
      });
      expect(scrollt, `${naam} scrolls sideways`).toBe(false);
    }
  }
  // 6b has no forward button, so no Volgende stap (Task 30).
  await expect(volgendeStap(page)).toHaveCount(0);

  const lijst = await berekening(page);
  expect(lijst.map(([label]) => label)).toEqual([
    'Kenmerk',
    'Belastingjaar',
    'Status',
    'Rekenregels',
    'Parameters',
  ]);
  expect(lijst[0]?.[1]).toMatch(/^pa-2026-[0-9a-f]{8}$/);
  expect(lijst.slice(1, 3)).toEqual([
    ['Belastingjaar', '2026'],
    ['Status', 'INDICATIEF'],
  ]);
  expect(lijst[3]?.[1]).toMatch(/^pa_prognose_2026, versie \d+$/);
  expect(lijst[4]).toEqual(['Parameters', '2026.1 — nog niet bevestigd door de Belastingdienst']);

  const gegevens = page.getByRole('table', { name: GEGEVENS });
  expect(await kolommen(gegevens)).toEqual(['Gegeven', 'Waarde', 'Bron', 'Peildatum', 'Soort']);
  const geboorte = gegevens.getByRole('row').filter({ hasText: 'Geboortedatum' });
  expect((await geboorte.locator('th, td').allTextContents()).map(gewoon)).toEqual([
    'Geboortedatum',
    '12 mei 1958',
    'BRP',
    '31 augustus 2026',
    'Brongegeven',
  ]);
  // Every value by its unit or in the API's words (contract 1.3.0, Task 30a): amounts in euros,
  // codes in words, no raw code anywhere in the value column.
  const waarden = new Map<string, string>();
  for (const rij of await gegevens.getByRole('row').all()) {
    const cellen = (await rij.locator('th, td').allTextContents()).map(gewoon);
    if (cellen[0] !== undefined && cellen[1] !== undefined) waarden.set(cellen[0], cellen[1]);
  }
  expect(waarden.get('Bruto inkomen gerealiseerd (Pensioen — Metabo BV)')).toBe('€ 13.850');
  expect(waarden.get('Type inkomstenbron (Pensioen — Metabo BV)')).toBe('Pensioen');
  expect(waarden.get('Status loonheffingskorting (Pensioen — Metabo BV)')).toBe('Ja');
  expect(waarden.get('Inhoudingsplichtige (Pensioen — Metabo BV)')).toBe('Metabo BV');
  expect(waarden.get('Fiscale woonstatus')).toBe('Nederland');
  expect(waarden.get('Instantie met loonheffingskorting in scenario B')).toBe('Niet gekozen');
  // An empty end date is an open-ended relation, not an unknown value (owner, Task 30a I1).
  const einddata = [...waarden].filter(([kop]) => kop.startsWith('Einddatum inkomstenbron'));
  expect(einddata.length).toBeGreaterThan(0);
  for (const [kop, waarde] of einddata) expect(waarde, kop).toBe('Geen einddatum');
  // A bare number, also one with a decimal comma as the page once wrote amounts, is raw.
  const RAUW = /^(JA|NEE|ONBEKEND|PENSIOEN|LIJFRENTE|NL|P\d+|b-[0-9a-z]{4}|\d+([.,]\d+)?)$/;
  // Only the year is a bare number; every other number is an amount in euros.
  for (const [kop, waarde] of waarden) {
    if (kop !== 'Gegeven' && kop !== 'Belastingjaar') expect(waarde, kop).not.toMatch(RAUW);
  }
  expect(waarden.get('Belastingjaar')).toBe('2026');

  const regels = page.getByRole('table', { name: REGELS });
  expect(await kolommen(regels)).toEqual([
    'Regel',
    'Wat de regel doet',
    'Uitkomst',
    'Wettelijke grondslag',
  ]);
  expect(await regelcodes(regels)).toEqual(
    ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map((n) => `F${n}`)
  );

  const parameters = page.getByRole('table', { name: PARAMETERS });
  expect(await kolommen(parameters)).toEqual(['Parameter', 'Waarde', 'Bron', 'Status']);
  const box1 = parameters.getByRole('link', { name: BOX1 }).first();
  await expect(box1).toHaveAttribute('href', /^https:\/\/www\.belastingdienst\.nl\//);
  await expectAccessible(page);

  await page.getByRole('link', { name: 'Vorige stap' }).click();
  await expect(page).toHaveURL('/uitleg');
  await expect(page.getByRole('heading', { level: 1, name: UITLEG })).toBeFocused();
});

test('under NIET_BEREKENBAAR explains without amounts, or the 503 card (lh-ontbreekt)', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Scenario:' }).selectOption('lh-ontbreekt');
  await page.goto('/uitleg');
  await controleerKop(page, '/uitleg', UITLEG);

  if (!(await wachtOpStappen(page))) {
    tak('503: the rule engine was not reachable');
    await controleerFout(page);
    return;
  }
  tak('NIET_BEREKENBAAR from the rule engine');

  const gelezen = await stappen(page);
  expect(gelezen.map(([titel]) => titel)).toEqual(TITELS);
  expect(gelezen[0]?.[1]).toBe(
    'De berekening kijkt naar al uw inkomsten samen. Elke instantie ziet alleen haar eigen uitkering.'
  );
  await expect(page.getByRole('main')).not.toContainText('€');
  await expectAccessible(page);

  // The same route as with a forecast (owner, one route).
  await controleerKnoppen(page, VERGELIJK, '/scenarios', NAAR_VOLGENDE);
  await page.getByRole('link', { name: GEGEVENS_EN_REGELS }).click();
  await controleerKop(page, '/uitleg/gegevens-en-regels', GEGEVENS_EN_REGELS);
  expect(await wachtOpSpoor(page)).toBe(true);
  await expect(volgendeStap(page)).toHaveCount(0);
  expect(await berekening(page)).toContainEqual(['Status', 'NIET BEREKENBAAR']);
  // The rules that produce amounts (F04 to F10) are left out by the API.
  const regels = page.getByRole('table', { name: REGELS });
  expect(await regelcodes(regels)).toEqual(['F01', 'F02', 'F03', 'F11', 'F12']);
  await expect(regels).not.toContainText('€');
  // The inputs are source data, not calculated amounts: written in euros; the withholding Metabo
  // did not deliver reads Niet bekend, never € 0.
  const gegevens = page.getByRole('table', { name: GEGEVENS });
  const ontbreekt = gegevens
    .getByRole('row')
    .filter({ hasText: 'Ingehouden loonheffing (Pensioen — Metabo BV)' });
  expect((await ontbreekt.locator('td').first().textContent())?.trim()).toBe('Niet bekend');
  const bruto = gegevens
    .getByRole('row')
    .filter({ hasText: 'Bruto inkomen gerealiseerd (Pensioen — Metabo BV)' });
  expect(gewoon((await bruto.locator('td').first().textContent()) ?? '')).toMatch(/^€ [\d.,]+$/);
  await expectAccessible(page);
});

test('shows the 503 card on both screens when the calculation is not available', async ({
  page,
}) => {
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

  await page.goto('/uitleg');
  await controleerKop(page, '/uitleg', UITLEG);
  await controleerFout(page);
  await expect(page.getByRole('link', { name: GEGEVENS_EN_REGELS })).toHaveCount(0);
  await expect(page.getByRole('link', { name: VERGELIJK })).toHaveCount(0);
  await expect(volgendeStap(page)).toHaveCount(0);

  await page.goto('/uitleg/gegevens-en-regels');
  await controleerKop(page, '/uitleg/gegevens-en-regels', GEGEVENS_EN_REGELS);
  await expect(page.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/uitleg');
  await controleerFout(page);
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(volgendeStap(page)).toHaveCount(0);
});
