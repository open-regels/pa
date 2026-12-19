// The notice about the version of the rules (src/features/regelversies/), for the page tests.
import { screen } from '@testing-library/react';
import { expect } from 'vitest';

import type { Prognose } from '../api/schemas';

/** The same forecast, made with a fictional version that is the current one. */
export const metFictieveRegels = (prognose: Prognose): Prognose => ({
  ...prognose,
  spoor: {
    ...prognose.spoor,
    regelversie: { ...prognose.spoor.regelversie, fictief: true, huidig: true },
  },
});

const FICTIEF =
  'Versie 2026.2 is een fictief voorbeeld. Deze regels hebben nooit gegolden. Gebruik deze bedragen niet.';

/** The notice is on the page once, before the first amount. */
export async function verwachtMeldingVoorBedragen() {
  expect(await screen.findAllByText(FICTIEF)).toHaveLength(1);
  const [ervoor] = (screen.getByRole('main').textContent ?? '').split(FICTIEF);
  expect(ervoor).not.toContain('€');
}

export const geenMelding = () => screen.queryByText(/fictief voorbeeld/) === null;
