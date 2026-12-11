// @vitest-environment jsdom
// Screen 1a, Start (spec, "1a. Start"): static page copy, no API call.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { expectNoAxeViolations } from '../test/axe';
import { renderPagina, verbodenFetch } from '../test/render';
import { StartPage } from './StartPage';

const toon = () => renderPagina({ patroon: '/', pad: '/', element: <StartPage /> });

const lijst = (kaart: string) =>
  within(within(screen.getByRole('region', { name: kaart })).getByRole('list'))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('StartPage', () => {
  it('shows the H1, the introduction and no step', async () => {
    toon();

    const kop = await screen.findByRole('heading', {
      level: 1,
      name: 'Krijg inzicht in uw belasting over 2026',
    });
    // Focus moves in an effect after the H1 is committed: wait for it, not only for the H1.
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).not.toHaveAttribute('aria-describedby');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      screen.getByText(
        'We brengen uw inkomsten en inhoudingen samen en maken een persoonlijke schatting.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Stap /)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Vorige stap' })).toBeNull();
  });

  it('shows the three cards with their lists', async () => {
    toon();
    await screen.findByRole('heading', { level: 1 });

    expect(lijst('Wat kunt u verwachten?')).toEqual([
      'Inzicht in uw inkomsten',
      'Een schatting van uw belasting',
      'Of u misschien moet bijbetalen',
      'Wat u daarna kunt doen',
    ]);
    expect(
      within(screen.getByRole('region', { name: 'Voor wie is dit?' })).getByText(
        'Voor mensen die het hele jaar 2026 de AOW-leeftijd hebben, in Nederland wonen en inkomsten hebben uit AOW, pensioen of lijfrente.'
      )
    ).toBeInTheDocument();
    expect(lijst('Goed om te weten')).toEqual([
      'Dit is een schatting. Het is geen aanslag van de Belastingdienst.',
      'We veranderen niets bij uw uitkeringsinstanties of bij de Belastingdienst.',
      'In deze proefversie ziet u voorbeeldgegevens, niet uw eigen gegevens.',
    ]);
  });

  it('links Start mijn overzicht to /situatie and shows the small print', async () => {
    const router = toon();
    await screen.findByRole('heading', { level: 1 });

    expect(
      screen.getByText('Indicatieve prognose, geen definitieve belastingaanslag.')
    ).toBeInTheDocument();
    const start = screen.getByRole('link', { name: 'Start mijn overzicht' });
    expect(start).toHaveAttribute('href', '/situatie');
    await expectNoAxeViolations(document.body);

    await userEvent.click(start);
    expect(router.state.location.pathname).toBe('/situatie');
  });
});
