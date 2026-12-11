// Screens 3 and 3b on the built site, with the preview's API, in scenario `lhk-onbekend`: Recycle
// Steel BV did not deliver its loonheffingskorting status. The citizen gives it (`Nee`) on 3b and
// comes back to screen 3 with the changed row. GET /loonheffingskorting asks the rule engine for
// F11 only: without Operaton the API answers with the rows and `Deze uitleg is nu niet
// beschikbaar.` in place of the signal (contract, listLoonheffingskorting). This walkthrough reads
// which of the two the API gave on the first visit and expects the same after saving, so it
// passes with or without Operaton. It therefore cannot fail on F11 itself (an API that always
// falls back passes too): once CI runs the walkthroughs with an engine (Part 8), assert the F11
// text outright (Task 27 review, M1). 3b's own call (GET /loonheffingskorting/{bronId}) never
// asks the engine.
import { expect, expectAccessible, test } from './support';

const TITEL = 'Controleer uw loonheffingskorting';
const RECYCLE = 'Recycle Steel BV — Pensioen';
const ONBEKEND_ZIN = 'We weten niet of de korting hier aanstaat. We tellen dit niet als nee.';
const SIGNAAL_2 =
  'Aandachtspunt: de loonheffingskorting staat bij 2 instanties aan. Dat mag maar bij één instantie. Daardoor wordt er waarschijnlijk te weinig belasting ingehouden.';
const AANVULLING =
  'Bij Recycle Steel BV weten we het niet. Misschien staat de korting daar ook aan.';
const NIET_BESCHIKBAAR = 'Deze uitleg is nu niet beschikbaar.';

test('give an unknown loonheffingskorting status and go on', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Scenario:' }).selectOption('lhk-onbekend');
  await page.goto('/loonheffingskorting');

  await expect(page.getByRole('heading', { level: 1, name: TITEL })).toHaveAccessibleDescription(
    'Stap 3 van 8: Inkomsten en inhoudingen controleren'
  );
  // The rows wait for the API, which waits for Operaton (up to its own 10 s time limit).
  const recycle = page.getByRole('region', { name: RECYCLE });
  await expect(recycle.getByText('ONBEKEND')).toBeVisible({ timeout: 15_000 });
  await expect(recycle.getByText(ONBEKEND_ZIN)).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'SVB — AOW' })
      .getByText('Volgens SVB · peildatum 31 augustus 2026')
  ).toBeVisible();
  const signaal = page.getByText(new RegExp(`^(${SIGNAAL_2}|${NIET_BESCHIKBAAR})$`));
  await expect(signaal).toBeVisible();
  const metOperaton = (await signaal.textContent()) === SIGNAAL_2;
  if (metOperaton) await expect(page.getByText(AANVULLING)).toBeVisible();
  await expectAccessible(page);

  await recycle.getByRole('link', { name: 'Opgeven' }).click();

  await expect(page).toHaveURL(/\/loonheffingskorting\/b-[0-9a-z]{4}$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Loonheffingskorting bij Recycle Steel BV' })
  ).toBeFocused();
  const groep = page.getByRole('group', {
    name: 'Wordt bij Recycle Steel BV loonheffingskorting toegepast?',
  });
  await expect(groep.getByRole('radio', { name: 'Weet ik niet' })).toBeChecked();
  await expectAccessible(page);

  await groep.getByRole('radio', { name: 'Nee' }).check();
  await page.getByRole('button', { name: 'Opslaan' }).click();

  await expect(page).toHaveURL('/loonheffingskorting');
  await expect(page.getByRole('heading', { level: 1, name: TITEL })).toBeFocused();
  await expect(recycle.getByText('NEE')).toBeVisible({ timeout: 15_000 });
  await expect(recycle.getByText('Door u opgegeven')).toBeVisible();
  await expect(recycle.getByRole('link', { name: 'Wijzigen' })).toBeVisible();
  await expect(recycle.getByText(ONBEKEND_ZIN)).toHaveCount(0);
  // The signal as the API now gives it: still 2 payers, no unknown one left.
  await expect(page.getByText(metOperaton ? SIGNAAL_2 : NIET_BESCHIKBAAR)).toBeVisible();
  await expect(page.getByText(AANVULLING)).toHaveCount(0);
  await expectAccessible(page);

  await page.getByRole('link', { name: 'Klopt, ga verder' }).click();

  await expect(page).toHaveURL('/inkomen');
  await expect(page.getByRole('heading', { level: 1, name: 'Uw verwachte inkomen' })).toBeFocused();
});

// Owner's decision of 11 December 2026 (next-step link): `Volgende stap ›` sits right-aligned on
// the row of `‹ Vorige stap` on a desktop, nothing overflows on a phone, and it leads where
// `Klopt, ga verder` does.
test('Volgende stap sits opposite Vorige stap and goes on', async ({ page }, testInfo) => {
  await page.goto('/loonheffingskorting');

  const vorige = page.getByRole('link', { name: 'Vorige stap' });
  const volgende = page.getByRole('link', { name: 'Volgende stap' });
  // It appears with the page's own forward button, once the rows are there.
  await expect(volgende).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('link', { name: 'Klopt, ga verder' })).toHaveAttribute(
    'href',
    (await volgende.getAttribute('href'))!
  );
  await expectAccessible(page);

  if (testInfo.project.name === 'mobiel') {
    const past = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(past).toBe(true);
  } else {
    const links = (await vorige.boundingBox())!;
    const rechts = (await volgende.boundingBox())!;
    const midden = (b: { y: number; height: number }) => b.y + b.height / 2;
    expect(Math.abs(midden(rechts) - midden(links))).toBeLessThanOrEqual(4);
    expect(rechts.x).toBeGreaterThan(links.x + links.width);
    // Right-aligned: its right edge on that of the H1's column.
    const kop = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
    expect(Math.abs(rechts.x + rechts.width - (kop.x + kop.width))).toBeLessThanOrEqual(2);
  }

  await volgende.click();

  await expect(page).toHaveURL('/inkomen');
  await expect(page.getByRole('heading', { level: 1, name: 'Uw verwachte inkomen' })).toBeFocused();
});
