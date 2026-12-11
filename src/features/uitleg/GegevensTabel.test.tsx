// @vitest-environment jsdom
// Screen 6b's inputs table: each value written by the API's unit (`eenheid`) or in the API's
// words (`waardeTekst`), never guessed from its shape (contract 1.3.0, Task 30a). The page's
// tests cover the contract examples; this covers every unit, also those the examples lack.
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SpoorInvoer } from '../../api/schemas';
import { expectNoAxeViolations } from '../../test/axe';
import { verbodenFetch } from '../../test/render';
import { GegevensTabel, type GegevensTabelTeksten } from './GegevensTabel';

const TEKST: GegevensTabelTeksten = {
  caption: 'Gebruikte gegevens',
  kolommen: ['Gegeven', 'Waarde', 'Bron', 'Peildatum', 'Soort'],
  soort: { BRON: 'Brongegeven', BURGER: 'Door u opgegeven' },
  metBron: (omschrijving, bron) => `${omschrijving} (${bron})`,
  nietBekend: 'Niet bekend',
  ja: 'Ja',
  nee: 'Nee',
};

const invoer = (
  omschrijving: string,
  waarde: SpoorInvoer['waarde'],
  eenheid: SpoorInvoer['eenheid'],
  waardeTekst?: string
): SpoorInvoer => ({
  gegeven: omschrijving,
  omschrijving,
  waarde,
  eenheid,
  ...(waardeTekst === undefined ? {} : { waardeTekst }),
  herkomst: 'BRON',
});

const waarden = () =>
  within(screen.getByRole('table', { name: TEKST.caption }))
    .getAllByRole('row')
    .slice(1)
    .map((rij) => [
      within(rij).getByRole('rowheader').textContent,
      (within(rij).getAllByRole('cell')[0]?.textContent ?? '').replace(/\s+/g, ' '),
    ]);

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GegevensTabel', () => {
  it('writes each value by its unit', async () => {
    const { container } = render(
      <GegevensTabel
        invoer={[
          invoer('Bedrag', 13850, 'EURO'),
          invoer('Bedrag met centen', 402.55, 'EURO'),
          invoer('Datum', '1958-05-12', 'DATUM'),
          invoer('Jaar', 2026, 'JAAR'),
          invoer('Ja', true, 'JA_NEE'),
          invoer('Nee', false, 'JA_NEE'),
          invoer('Land', 'NL', 'LAND'),
          invoer('Tekst', '2026-05-12 is geen datum hier', 'TEKST'),
        ]}
        bronnamen={new Map()}
        tekst={TEKST}
      />
    );

    expect(waarden()).toEqual([
      ['Bedrag', '€ 13.850'],
      ['Bedrag met centen', '€ 402,55'],
      ['Datum', '12 mei 1958'],
      ['Jaar', '2026'],
      ['Ja', 'Ja'],
      ['Nee', 'Nee'],
      ['Land', 'Nederland'],
      // Text is shown as it is, even when it looks like a date.
      ['Tekst', '2026-05-12 is geen datum hier'],
    ]);
    await expectNoAxeViolations(container);
  });

  it('shows the API’s words for a code, and a code without words as it is', async () => {
    const { container } = render(
      <GegevensTabel
        invoer={[
          invoer('Soort', 'PENSIOEN', 'CODE', 'Pensioen'),
          invoer('Onbekende code', 'XYZ', 'CODE'),
        ]}
        bronnamen={new Map()}
        tekst={TEKST}
      />
    );

    expect(waarden()).toEqual([
      ['Soort', 'Pensioen'],
      ['Onbekende code', 'XYZ'],
    ]);
    await expectNoAxeViolations(container);
  });

  it('writes a missing value as not known, never 0, unless the API gives words for it', async () => {
    const { container } = render(
      <GegevensTabel
        invoer={[
          invoer('Ontbrekend bedrag', null, 'EURO'),
          invoer('Ontbrekende datum', null, 'DATUM'),
          invoer('Geen keuze', null, 'CODE', 'Niet gekozen'),
          // An empty end date, an open-ended relation (owner, Task 30a I1): no special case for
          // D08 here, only the API's words.
          invoer('Einddatum', null, 'DATUM', 'Geen einddatum'),
        ]}
        bronnamen={new Map()}
        tekst={TEKST}
      />
    );

    expect(waarden()).toEqual([
      ['Ontbrekend bedrag', 'Niet bekend'],
      ['Ontbrekende datum', 'Niet bekend'],
      ['Geen keuze', 'Niet gekozen'],
      ['Einddatum', 'Geen einddatum'],
    ]);
    await expectNoAxeViolations(container);
  });

  it('writes a value that does not fit its unit as it is, rather than guessing', async () => {
    const { container } = render(
      <GegevensTabel
        invoer={[
          invoer('Raar bedrag', 'veel', 'EURO'),
          invoer('Rare datum', 12, 'DATUM'),
          invoer('Geen datum', 'xyz', 'DATUM'),
        ]}
        bronnamen={new Map()}
        tekst={TEKST}
      />
    );

    expect(waarden()).toEqual([
      ['Raar bedrag', 'veel'],
      ['Rare datum', '12'],
      ['Geen datum', 'xyz'],
    ]);
    await expectNoAxeViolations(container);
  });
});
