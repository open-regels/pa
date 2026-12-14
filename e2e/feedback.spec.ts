// The feedback form in the test band (acc only), on the built site under the deployed CSP.
import { expect, test } from './support';

// The spike of plan Task 2: the widget's stylesheet and its SHA worker load from 'self', and it
// solves a challenge from the preview server's API (signed with the development key that
// vite/paApiPlugin.js gives the scenarios-mode preview). support.ts fails the test on any CSP
// violation. It passed on desktop and mobile on 14 December 2026, with the widget mounted in
// the band for the spike; that mount is gone, so the test is fixme until Task 5 mounts the
// widget in the feedback modal. Task 6 replaces it with the walkthrough that opens the modal
// and solves the widget there.
test.fixme('the ALTCHA widget solves its challenge under the deployed CSP', async ({ page }) => {
  await page.goto('/');

  const widget = page.locator('altcha-widget');
  // The check must be visible as a box with a checkbox in it, not just its label. The build
  // once lowered the widget's light-dark() colours into values the browser rejects, which left
  // both without a border (LVG, 5 December 2026); AltchaWidget.module.scss sets them from LUX.
  const vakje = widget.getByRole('checkbox', { name: 'Ik ben geen robot' });
  for (const element of [vakje, widget.locator('.altcha-main')]) {
    await expect(element).toHaveCSS('border-top-style', 'solid');
    expect(
      await element.evaluate((e) => parseFloat(getComputedStyle(e).borderTopWidth))
    ).toBeGreaterThan(0);
  }
  await vakje.click();

  await expect(widget.locator('[data-state="verified"]')).toBeVisible({ timeout: 15_000 });
  await expect(widget.getByText('Geverifieerd')).toBeVisible();
});
