// The feedback form in the test band (acc only), on the built site under the deployed CSP.
// The acceptance build (`--mode scenarios`) has the form; the stable build has neither the form
// nor the feedback operations. The widget's stylesheet and its SHA worker load from 'self', and it
// solves a challenge from the preview server's API (signed with the development key that
// vite/paApiPlugin.js gives the scenarios-mode preview). support.ts fails a test on any CSP
// violation.
import { expect, expectAccessible, test } from './support';

test('feedback on acc: open, fill, add a screenshot, send', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Feedback' }).click();

  const modal = page.getByRole('dialog', { name: 'Feedback geven' });
  await expect(modal).toBeVisible();

  // Three sections; name and email side by side where they fit, stacked on a phone.
  for (const sectie of ['Over u', 'Uw feedback', 'Schermafbeeldingen (niet verplicht)']) {
    await expect(modal.getByRole('group', { name: sectie })).toBeVisible();
  }
  const naam = await modal.getByRole('textbox', { name: 'Naam' }).boundingBox();
  const email = await modal.getByRole('textbox', { name: 'E-mailadres' }).boundingBox();
  if (test.info().project.name === 'mobiel') {
    expect(email!.y).toBeGreaterThanOrEqual(naam!.y + naam!.height);
  } else {
    expect(email!.y).toBeCloseTo(naam!.y, 0);
  }

  await modal
    .getByLabel('Wat wilt u ons laten weten?')
    .fill('De pagina laadt, maar de knop is moeilijk te vinden.');
  await modal.getByLabel('Schermafbeeldingen').setInputFiles('e2e/fixtures/schermafbeelding.png');
  await expect(modal.getByRole('img', { name: 'schermafbeelding.png' })).toBeVisible();

  // Sending needs the ALTCHA check first.
  const versturen = modal.getByRole('button', { name: 'Versturen' });
  await expect(versturen).toBeDisabled();

  // The check must be visible as a box with a checkbox in it, not just its label. The build
  // once lowered the widget's light-dark() colours into values the browser rejects, which left
  // both without a border (LVG, 5 December 2026); AltchaWidget.module.scss sets them from LUX.
  const widget = modal.locator('altcha-widget');
  const vakje = widget.getByRole('checkbox', { name: 'Ik ben geen robot' });
  for (const element of [vakje, widget.locator('.altcha-main')]) {
    await expect(element).toHaveCSS('border-top-style', 'solid');
    expect(
      await element.evaluate((e) => parseFloat(getComputedStyle(e).borderTopWidth))
    ).toBeGreaterThan(0);
  }
  await vakje.click();
  await expect(widget.locator('[data-state="verified"]')).toBeVisible({ timeout: 15_000 });
  await expect(versturen).toBeEnabled();

  await expectAccessible(page);

  // GitLab is not configured in the preview server, so the API answers 503.
  await versturen.click();
  await expect(modal.getByRole('alert')).toContainText('Probeer het later opnieuw.');

  await expectAccessible(page);
});

test('stable: no feedback @zonder-scenarios', async ({ page, request }) => {
  await page.goto('/');

  await expect(page.getByRole('complementary', { name: 'Proefomgeving' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Feedback' })).toHaveCount(0);

  // The preview's API must not take the scenarios-mode defaults of the acceptance build.
  const antwoord = await request.get('/api/v1/feedback/uitdaging');
  expect(antwoord.status()).toBe(404);
});
