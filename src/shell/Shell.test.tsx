// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SCENARIO_SLEUTEL, SESSIE_SLEUTEL } from '../api/client';
import { expectNoAxeViolations } from '../test/axe';
import { verbodenFetch } from '../test/render';
import { Shell } from './Shell';
import { shellRoute } from './shellRoute';

const BAND = 'Proefomgeving · voorbeeldgegevens';

const opgeslagen = new Map<string, string>();
const opslag = {
  getItem: vi.fn((sleutel: string) => opgeslagen.get(sleutel) ?? null),
  setItem: vi.fn((sleutel: string, waarde: string) => void opgeslagen.set(sleutel, waarde)),
};

const inhoudLoader = vi.fn(() => null);

const toon = (pad = '/inkomsten') => {
  const router = createMemoryRouter(
    [
      shellRoute([
        {
          path: '*',
          loader: inhoudLoader,
          element: (
            <>
              <h1>Inhoud</h1>
              <a href="#verder">Verder</a>
            </>
          ),
        },
      ]),
    ],
    { initialEntries: [pad] }
  );
  render(<RouterProvider router={router} />);
  return router;
};

beforeEach(() => {
  opgeslagen.clear();
  vi.stubGlobal('sessionStorage', opslag);
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('Shell', () => {
  it('has the band, the header, the content in main and the footer, without axe violations', async () => {
    vi.stubEnv('VITE_SCENARIOS', 'aan');
    toon();

    const band = await screen.findByRole('complementary', { name: 'Proefomgeving' });
    expect(within(band).getByText(BAND)).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByText('Inhoud')).toBeInTheDocument();

    const kop = screen.getByRole('banner');
    expect(within(kop).getByRole('link', { name: 'Persoonlijke Assistent' })).toHaveAttribute(
      'href',
      '/'
    );
    expect(within(kop).getByRole('link', { name: 'Mijn account' })).toHaveAttribute(
      'href',
      '/account'
    );

    const voet = screen.getByRole('contentinfo');
    expect(within(voet).getByText(/Persoonlijke Assistent · proefversie/)).toBeInTheDocument();
    expect(within(voet).getByRole('link', { name: 'Over deze proefversie' })).toHaveAttribute(
      'href',
      '/account'
    );

    await expectNoAxeViolations(document.body);
  });

  it('puts the skip link first in the tab order, and it moves focus to main', async () => {
    const user = userEvent.setup();
    toon();
    await screen.findByRole('main');
    (document.activeElement as HTMLElement | null)?.blur();

    await user.tab();

    const overslaan = screen.getByRole('link', { name: 'Naar de inhoud' });
    expect(overslaan).toHaveFocus();

    await user.keyboard('{Enter}');

    expect(screen.getByRole('main')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Verder' })).toHaveFocus();
  });

  it('shows "lokale build" without build variables', async () => {
    vi.stubEnv('VITE_BUILD_SHA', '');
    vi.stubEnv('VITE_BUILD_RUN', '');
    toon();

    const band = await screen.findByRole('complementary', { name: 'Proefomgeving' });
    expect(within(band).getByText(/lokale build/)).toBeInTheDocument();
  });

  it('shows the release number and the build in the band', async () => {
    vi.stubGlobal('__APP_VERSION__', '2026.12.0');
    vi.stubEnv('VITE_BUILD_SHA', 'c80d7d7a1c4e2b7d3f8a9016c5d4e2b7a3f81c40');
    vi.stubEnv('VITE_BUILD_RUN', '4');
    toon();

    expect(await screen.findByText('v2026.12.0 · build c80d7d7 · #4')).toBeInTheDocument();
  });
});

describe('Scenario switch', () => {
  it('shows only in a build with VITE_SCENARIOS=aan, set to the bram scenario by default', async () => {
    vi.stubEnv('VITE_SCENARIOS', 'aan');
    toon();

    const keuze = await screen.findByRole('combobox', { name: 'Scenario:' });
    expect(keuze).toHaveValue('bram');
    expect(
      within(keuze)
        .getAllByRole('option')
        .map((optie) => optie.textContent)
    ).toEqual([
      'Loonheffingskorting bij meer instanties',
      'Loonheffingskorting bij één instantie',
      'Loonheffingskorting onbekend',
      'Loonheffing ontbreekt',
    ]);
  });

  it.each([undefined, '', 'uit', 'on'])('is absent with VITE_SCENARIOS=%s', async (vlag) => {
    vi.stubEnv('VITE_SCENARIOS', vlag);
    toon();

    await screen.findByRole('complementary', { name: 'Proefomgeving' });
    expect(screen.queryByRole('combobox', { name: 'Scenario:' })).not.toBeInTheDocument();
  });

  it('keeps the chosen scenario and goes to the start, reloading the content', async () => {
    vi.stubEnv('VITE_SCENARIOS', 'aan');
    const user = userEvent.setup();
    const router = toon('/prognose');
    const keuze = await screen.findByRole('combobox', { name: 'Scenario:' });
    const geladen = inhoudLoader.mock.calls.length;

    await user.selectOptions(keuze, 'lh-ontbreekt');

    expect(opslag.setItem).toHaveBeenCalledWith(SCENARIO_SLEUTEL, 'lh-ontbreekt');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await vi.waitFor(() => expect(inhoudLoader.mock.calls.length).toBeGreaterThan(geladen));
    expect(screen.getByRole('combobox', { name: 'Scenario:' })).toHaveValue('lh-ontbreekt');
  });

  it('reads no browser storage while rendering', () => {
    const router = createMemoryRouter(
      [
        {
          path: '*',
          element: (
            <Shell scenario="lhk-een" scenarioKeuze>
              Inhoud
            </Shell>
          ),
        },
      ],
      { initialEntries: ['/inkomsten'] }
    );
    // Creating the router reads React Router's own key; only rendering is measured.
    opslag.getItem.mockClear();

    render(<RouterProvider router={router} />);

    expect(opslag.getItem).not.toHaveBeenCalled();
    expect(screen.getByRole('combobox', { name: 'Scenario:' })).toHaveValue('lhk-een');
  });
});

describe('Test band order', () => {
  // Left to right on the one row: text, switch (when shown), Opnieuw beginnen, build line.
  it.each([
    ['with the scenario switch', 'aan'],
    ['without the scenario switch', undefined],
  ])('has its parts in reading order %s', async (_naam, vlag) => {
    vi.stubEnv('VITE_SCENARIOS', vlag);
    vi.stubEnv('VITE_BUILD_SHA', '');
    vi.stubEnv('VITE_BUILD_RUN', '');
    toon();

    const band = await screen.findByRole('complementary', { name: 'Proefomgeving' });
    const delen = [
      within(band).getByText(BAND),
      ...(vlag ? [within(band).getByRole('combobox', { name: 'Scenario:' })] : []),
      within(band).getByRole('button', { name: 'Opnieuw beginnen' }),
      within(band).getByText(/lokale build/),
    ];
    for (let i = 1; i < delen.length; i += 1) {
      expect(
        delen[i - 1]!.compareDocumentPosition(delen[i]!) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
  });
});

describe('Opnieuw beginnen', () => {
  it.each([undefined, 'aan'])('is in the band with VITE_SCENARIOS=%s', async (vlag) => {
    vi.stubEnv('VITE_SCENARIOS', vlag);
    toon();

    const band = await screen.findByRole('complementary', { name: 'Proefomgeving' });
    expect(within(band).getByRole('button', { name: 'Opnieuw beginnen' })).toBeInTheDocument();
    await expectNoAxeViolations(band);
  });

  it('starts a new sandbox session and goes to the start, reloading the content', async () => {
    const user = userEvent.setup();
    opgeslagen.set(SESSIE_SLEUTEL, '3f2b8c1e-5d4a-4b7e-9c2f-0a1b2c3d4e5f');
    const router = toon('/inkomsten');
    const knop = await screen.findByRole('button', { name: 'Opnieuw beginnen' });
    const geladen = inhoudLoader.mock.calls.length;

    await user.click(knop);

    const nieuw = opgeslagen.get(SESSIE_SLEUTEL);
    expect(nieuw).toMatch(/^[0-9a-f-]{36}$/);
    expect(nieuw).not.toBe('3f2b8c1e-5d4a-4b7e-9c2f-0a1b2c3d4e5f');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await vi.waitFor(() => expect(inhoudLoader.mock.calls.length).toBeGreaterThan(geladen));
  });
});

describe('shellRoute', () => {
  it('provides a fallback for the first load, so React Router does not warn', () => {
    expect(shellRoute([]).hydrateFallbackElement).toBeDefined();
  });
});
