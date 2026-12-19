// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '../../test/axe';
import { RegelversieMelding } from './RegelversieMelding';

const versie = (nummer: string, huidig: boolean, fictief: boolean) => ({
  beslissing: 'pa_prognose_2026',
  nummer,
  huidig,
  fictief,
  versie: 18,
  definitieId: 'pa_prognose_2026:18:89af2856',
});

const toon = (regelversie: ReturnType<typeof versie>) =>
  render(
    <main>
      <RegelversieMelding regelversie={regelversie} />
    </main>
  );

describe('RegelversieMelding', () => {
  it.each([
    [
      'a fictional earlier version',
      versie('2026.1', false, true),
      'Versie 2026.1 is een fictief voorbeeld. Deze regels hebben nooit gegolden. Gebruik deze bedragen niet.',
    ],
    [
      'a fictional current version',
      versie('2026.3', true, true),
      'Versie 2026.3 is een fictief voorbeeld. Deze regels hebben nooit gegolden. Gebruik deze bedragen niet.',
    ],
    [
      'an earlier version',
      versie('2026.2', false, false),
      'De bedragen van versie 2026.2 gelden niet meer. Gebruik ze niet.',
    ],
  ])('warns for %s', async (_naam, regelversie, tekst) => {
    const { container } = toon(regelversie);

    expect(screen.getByText(tekst).closest('.utrecht-alert--warning')).not.toBeNull();
    await expectNoAxeViolations(container);
  });

  it('shows nothing for the current version', () => {
    toon(versie('2026.2', true, false));
    expect(screen.getByRole('main')).toBeEmptyDOMElement();
  });
});
