// Bram's lijfrente with the spec's walkthrough values (spec 2b), shared by the walkthroughs that
// add it: by mouse (`vulLijfrenteIn`) or by keyboard (toetsenbord.spec.ts uses the same values).
import { type Page } from '@playwright/test';

import { expect } from '../support';

/** The form's labels and the walkthrough values, in the form's order (spec 2b). */
export const LIJFRENTE = {
  uitvoerder: { label: 'Naam van de uitvoerder', waarde: 'Verzekeraar Zekerheid' },
  bedragen: [
    { label: 'Bruto bedrag over heel 2026', waarde: '5000' },
    { label: 'Al ontvangen tot en met 31 augustus 2026', waarde: '3350' },
    { label: 'Ingehouden loonheffing tot en met 31 augustus 2026', waarde: '598' },
    { label: 'Ingehouden bijdrage Zvw tot en met 31 augustus 2026', waarde: '162,48' },
  ],
  korting: { groep: 'Wordt bij deze uitkering loonheffingskorting toegepast?', keuze: 'Nee' },
} as const;

/** The source card the added lijfrente gets on screen 2. */
export const LIJFRENTE_KAART = 'Lijfrente — Verzekeraar Zekerheid';
export const AANVULLEN = 'Krijgt u nog een andere uitkering, bijvoorbeeld een lijfrente?';
export const TOEGEVOEGD = 'De lijfrente is toegevoegd.';

/** Fills screen 2b with the walkthrough values; the page is on `/inkomsten/toevoegen`. */
export async function vulLijfrenteIn(page: Page): Promise<void> {
  await page.getByLabel(LIJFRENTE.uitvoerder.label).fill(LIJFRENTE.uitvoerder.waarde);
  for (const { label, waarde } of LIJFRENTE.bedragen) {
    await page.getByLabel(label, { exact: true }).fill(waarde);
  }
  await page
    .getByRole('group', { name: LIJFRENTE.korting.groep })
    .getByRole('radio', { name: LIJFRENTE.korting.keuze })
    .check();
}

/**
 * From screen 2, adds the lijfrente and comes back to screen 2 with it (spec 2 and 2b).
 * `opFormulier` runs on the filled form before it is sent, such as axe in a walkthrough.
 */
export async function voegLijfrenteToe(
  page: Page,
  opFormulier?: (page: Page) => Promise<void>
): Promise<void> {
  await page
    .getByRole('region', { name: AANVULLEN })
    .getByRole('link', { name: 'Inkomsten toevoegen' })
    .click();
  await expect(page).toHaveURL('/inkomsten/toevoegen');
  await vulLijfrenteIn(page);
  await opFormulier?.(page);
  await page.getByRole('button', { name: 'Toevoegen' }).click();
  await expect(page).toHaveURL('/inkomsten');
  await expect(page.getByText(TOEGEVOEGD)).toBeVisible();
}
