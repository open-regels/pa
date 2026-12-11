// The three status scenarios of the spec's "Mock data" (Task 34), chosen in the test band by
// their labels (Task 22). The plan names this file `scenarios.spec.ts`; that name is screen 7's
// walkthrough (Task 31), so these live here. The figures and statuses are the rule engine's:
// without the local Operaton they are skipped with the reason, never passed on the 503 card.
//
// `lh-ontbreekt` walks the one route of every status (owner's decision of 11 December 2026):
// 5 → 6 → 7 → 8 forward with `Volgende stap` and back with `Vorige stap`, without an amount. It
// replaces route.spec.ts, which walked the same route and passed on the 503 card without the
// engine.
import { type Locator, type Page } from '@playwright/test';

import {
  cellen,
  expect,
  expectAccessible,
  gewoon,
  kiesScenario,
  testMetRekenkern as test,
  volgendeStap,
  vorigeStap,
} from './support';

const WAT_ONTBREEKT = 'Wat ontbreekt er?';
const METABO_ONTBREEKT = 'Metabo BV heeft niet doorgegeven hoeveel loonheffing is ingehouden.';
const SALDO_KOP = 'Geschat te betalen bij de jaarafrekening';

/** The H1 of the page the test is on, once the page shows it. */
async function opPagina(page: Page, pad: string, titel: string) {
  await expect(page).toHaveURL(pad);
  await expect(page.getByRole('heading', { level: 1, name: titel })).toBeVisible();
}

/** Screen 5's headline amount, as one line. */
async function saldo(page: Page) {
  const kaart = page.getByRole('region', { name: SALDO_KOP });
  await expect(kaart).toBeVisible({ timeout: 15_000 });
  return { kaart, bedrag: gewoon(await kaart.locator('p').first().textContent()) };
}

test('lhk-een: one payer applies the credit, no signal, € 3.852,54 to pay', async ({ page }) => {
  await kiesScenario(page, 'lhk-een');

  await page.goto('/loonheffingskorting');
  await opPagina(page, '/loonheffingskorting', 'Controleer uw loonheffingskorting');
  const metabo = page.getByRole('region', { name: 'Metabo BV — Pensioen' });
  await expect(metabo.getByText('NEE', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole('region', { name: 'SVB — AOW' }).getByText('JA', { exact: true })
  ).toBeVisible();
  await expect(page.getByText(/^Aandachtspunt:/)).toHaveCount(0);
  await expect(page.getByText('Deze uitleg is nu niet beschikbaar.')).toHaveCount(0);
  await expectAccessible(page);

  await page.goto('/prognose');
  await opPagina(page, '/prognose', 'Uw belastingprognose');
  const { kaart, bedrag } = await saldo(page);
  expect(bedrag).toBe('€ 3.852,54');
  await expect(kaart.getByText('INDICATIEF', { exact: true })).toBeVisible();
  await expect(page.getByText(/De loonheffingskorting staat bij \d+ instanties aan/)).toHaveCount(
    0
  );
  await expectAccessible(page);
});

test('lhk-onbekend: the unknown status is not counted as nee, INDICATIEF', async ({ page }) => {
  await kiesScenario(page, 'lhk-onbekend');

  await page.goto('/loonheffingskorting');
  await opPagina(page, '/loonheffingskorting', 'Controleer uw loonheffingskorting');
  const recycle = page.getByRole('region', { name: 'Recycle Steel BV — Pensioen' });
  await expect(recycle.getByText('ONBEKEND', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(
    recycle.getByText('We weten niet of de korting hier aanstaat. We tellen dit niet als nee.')
  ).toBeVisible();
  await expect(recycle.getByRole('link', { name: 'Opgeven' })).toBeVisible();
  await expect(
    page.getByText(
      'Aandachtspunt: de loonheffingskorting staat bij 2 instanties aan. Dat mag maar bij één instantie. Daardoor wordt er waarschijnlijk te weinig belasting ingehouden.'
    )
  ).toBeVisible();
  await expect(
    page.getByText(
      'Bij Recycle Steel BV weten we het niet. Misschien staat de korting daar ook aan.'
    )
  ).toBeVisible();
  await expectAccessible(page);

  await page.goto('/prognose');
  await opPagina(page, '/prognose', 'Uw belastingprognose');
  const { kaart, bedrag } = await saldo(page);
  expect(bedrag).toMatch(/^€ [\d.]+,\d\d$/);
  await expect(kaart.getByText('INDICATIEF', { exact: true })).toBeVisible();
  await expect(page.getByText('Waarom is dit een schatting?')).toBeVisible();
  await expect(
    page.getByText('Bij Recycle Steel BV weten we niet of de loonheffingskorting aanstaat.')
  ).toBeVisible();
  await expectAccessible(page);
});

type Stap = { pad: string; titel: string; klaar: (page: Page) => Locator };

/** Screens 5 to 8, each with what it shows under NIET_BEREKENBAAR once its data is there. */
const ROUTE: Stap[] = [
  {
    pad: '/prognose',
    titel: 'Uw belastingprognose',
    klaar: (page) => page.getByRole('heading', { level: 2, name: WAT_ONTBREEKT }),
  },
  {
    pad: '/uitleg',
    titel: 'Uw belasting uitgelegd',
    klaar: (page) => page.getByRole('main').locator('ol > li').first(),
  },
  {
    pad: '/scenarios',
    titel: 'Wat gebeurt er als u uw situatie aanpast?',
    klaar: (page) => page.getByRole('heading', { level: 2, name: WAT_ONTBREEKT }),
  },
  {
    pad: '/volgende-stap',
    titel: 'Uw volgende stap',
    klaar: (page) => page.getByRole('region', { name: 'Bereken later opnieuw' }),
  },
];
const stap = (index: number): Stap => ROUTE[index]!;

test('lh-ontbreekt: NIET BEREKENBAAR, no amount on screens 4 to 8, one route 5 → 8 and back', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await kiesScenario(page, 'lh-ontbreekt');

  // 2: Metabo's source names what it did not deliver.
  await page.goto('/inkomsten');
  const metabo = page.getByRole('region', { name: 'Pensioen — Metabo BV' });
  await expect(metabo.getByText('ONVOLLEDIG', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(metabo.getByText('Ingehouden loonheffing ontbreekt.')).toBeVisible();

  // 4: what the sources delivered, in their table, and no calculated amount around it: no total,
  // no meter, no verzamelinkomen (spec 4); the missing items under their own heading.
  await page.goto('/inkomen');
  await opPagina(page, '/inkomen', 'Uw verwachte inkomen');
  const ontbreekt = page.getByRole('heading', { level: 2, name: WAT_ONTBREEKT });
  await expect(ontbreekt).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(METABO_ONTBREEKT)).toBeVisible();
  const tabel = page.getByRole('table', { name: 'Inkomen per bron' });
  // The table is there with what the sources delivered (spec 4), and has no total row.
  await expect(tabel).toBeVisible();
  expect(await cellen(tabel.getByRole('row', { name: /^Pensioen — Metabo BV/ }))).toEqual([
    'Pensioen — Metabo BV',
    '€ 13.850',
    '€ 6.150',
    '€ 20.000',
  ]);
  await expect(tabel.locator('tfoot')).toHaveCount(0);
  await expect(page.locator('meter')).toHaveCount(0);
  await expect(page.getByText(/verzamelinkomen/i)).toHaveCount(0);
  const buitenTabel = await page.getByRole('main').evaluate((main) => {
    const kopie = main.cloneNode(true) as HTMLElement;
    kopie.querySelectorAll('table').forEach((t) => t.remove());
    return kopie.textContent ?? '';
  });
  expect(buitenTabel).not.toContain('€');
  await expectAccessible(page);

  // 5: the status, the missing items under their heading, what to do; no amount.
  await volgendeStap(page).click();
  await opPagina(page, stap(0).pad, stap(0).titel);
  const kaart = page.getByRole('region', { name: 'We kunnen uw belasting nu niet berekenen' });
  await expect(kaart.getByText('NIET BEREKENBAAR', { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(kaart.getByRole('heading', { level: 2, name: WAT_ONTBREEKT })).toBeVisible();
  await expect(kaart.getByText(METABO_ONTBREEKT)).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Wat kunt u doen?' })).toBeVisible();

  // Forward through 5, 6 and 7 with Volgende stap, then 8: each without an amount.
  for (let index = 0; index < ROUTE.length; index += 1) {
    await expect(stap(index).klaar(page)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('main')).not.toContainText('€');
    if (stap(index).pad === '/scenarios') {
      await expect(page.getByRole('heading', { level: 2, name: WAT_ONTBREEKT })).toBeVisible();
      await expect(page.getByText(METABO_ONTBREEKT)).toBeVisible();
    }
    await expectAccessible(page);
    if (index === ROUTE.length - 1) break;
    await expect(volgendeStap(page)).toHaveAttribute('href', stap(index + 1).pad);
    await volgendeStap(page).click();
    await opPagina(page, stap(index + 1).pad, stap(index + 1).titel);
  }

  // 8 is the last step: the API's actions for what is missing, and no Volgende stap.
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Vraag de ontbrekende gegevens op',
    'Bereken later opnieuw',
  ]);
  await expect(volgendeStap(page)).toHaveCount(0);

  // Back with Vorige stap through every step.
  for (let index = ROUTE.length - 1; index > 0; index -= 1) {
    await expect(vorigeStap(page)).toHaveAttribute('href', stap(index - 1).pad);
    await vorigeStap(page).click();
    await opPagina(page, stap(index - 1).pad, stap(index - 1).titel);
    await expect(
      page.getByRole('heading', { level: 1, name: stap(index - 1).titel })
    ).toBeFocused();
  }
});
