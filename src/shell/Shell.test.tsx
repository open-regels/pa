// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, type RouteObject, RouterProvider } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { SCENARIO_SLEUTEL, SESSIE_SLEUTEL } from '../api/client';
import type { FeedbackMelding } from '../api/feedback';
import { expectNoAxeViolations } from '../test/axe';
import { contractEnum } from '../test/contractExamples';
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

// The feedback form's request and its ALTCHA check, for the cases with VITE_FEEDBACK=aan. The
// mock function is hoisted, so the module loaded afresh in those cases hands out the same one.
const { stuurFeedbackMock } = vi.hoisted(() => ({
  stuurFeedbackMock: vi.fn<(melding: FeedbackMelding) => Promise<{ nummer: number }>>(),
}));
vi.mock('../api/feedback', () => ({
  stuurFeedback: stuurFeedbackMock,
  FEEDBACK_UITDAGING_URL: '/api/v1/feedback/uitdaging',
}));
// The real widget solves a proof of work in a worker; a button stands in for it.
vi.mock('./feedback/AltchaWidget', () => ({
  AltchaWidget: ({ onOpgelost }: { onOpgelost: (payload: string) => void }) => (
    <button type="button" onClick={() => onOpgelost('payload')}>
      Ik ben geen robot
    </button>
  ),
}));

// jsdom has <dialog> but not its methods: showModal and close set the open attribute, and close
// fires "close", as a browser does.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

// Waits for the first load to finish: until then the shell's fallback is on screen, with a band
// of its own.
const toon = async (pad = '/inkomsten') => {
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
  await screen.findByRole('heading', { level: 1, name: 'Inhoud' });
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
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('Shell', () => {
  it('has the band, the header, the content in main and the footer, without axe violations', async () => {
    vi.stubEnv('VITE_SCENARIOS', 'aan');
    await toon();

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
    await toon();

    // On the first load of the document nothing has taken focus, so Tab starts at the top.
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
    await toon();

    const band = await screen.findByRole('complementary', { name: 'Proefomgeving' });
    expect(within(band).getByText(/lokale build/)).toBeInTheDocument();
  });

  it('shows the release number and the build in the band', async () => {
    vi.stubGlobal('__APP_VERSION__', '2026.12.0');
    vi.stubEnv('VITE_BUILD_SHA', 'c80d7d7a1c4e2b7d3f8a9016c5d4e2b7a3f81c40');
    vi.stubEnv('VITE_BUILD_RUN', '4');
    await toon();

    expect(await screen.findByText('v2026.12.0 · build c80d7d7 · #4')).toBeInTheDocument();
  });
});

describe('Scenario switch', () => {
  it('shows only in a build with VITE_SCENARIOS=aan, set to the bram scenario by default', async () => {
    vi.stubEnv('VITE_SCENARIOS', 'aan');
    await toon();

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

  it("offers exactly the contract's X-PA-Scenario values, the default first", async () => {
    vi.stubEnv('VITE_SCENARIOS', 'aan');
    await toon();

    const keuze = await screen.findByRole('combobox', { name: 'Scenario:' });
    const waarden = within(keuze)
      .getAllByRole('option')
      .map((optie) => (optie as HTMLOptionElement).value);
    const { waarden: contract, standaard } = contractEnum('Scenario');
    expect([...waarden].sort()).toEqual([...contract].sort());
    expect(waarden[0]).toBe(standaard);
  });

  it.each([undefined, '', 'uit', 'on'])('is absent with VITE_SCENARIOS=%s', async (vlag) => {
    vi.stubEnv('VITE_SCENARIOS', vlag);
    await toon();

    await screen.findByRole('complementary', { name: 'Proefomgeving' });
    expect(screen.queryByRole('combobox', { name: 'Scenario:' })).not.toBeInTheDocument();
  });

  it('keeps the chosen scenario and goes to the start, reloading the content', async () => {
    vi.stubEnv('VITE_SCENARIOS', 'aan');
    const user = userEvent.setup();
    const router = await toon('/prognose');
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

describe('Feedback in the band (acc only)', () => {
  // The switch (feedbackSchakelaar.ts) is read once, when the module loads, so each case loads
  // the shell afresh with the flag it is about.
  const laad = async (vlag: string | undefined) => {
    vi.stubEnv('VITE_FEEDBACK', vlag);
    vi.resetModules();
    const [{ shellRoute: route }, { RouteFout }] = await Promise.all([
      import('./shellRoute'),
      import('../pages/RouteFout'),
    ]);
    return { route, RouteFout };
  };

  const toonMet = (route: typeof shellRoute, kinderen: RouteObject[], pad: string) => {
    const router = createMemoryRouter([route(kinderen)], { initialEntries: [pad] });
    render(<RouterProvider router={router} />);
  };

  // The band of the page itself, once the first load is done (the fallback has a band of its
  // own). The first lazy load of the feedback module can take a while in a cold test run.
  const bandNaLaden = async (kop: string) => {
    await screen.findByRole('heading', { level: 1, name: kop });
    return screen.getByRole('complementary', { name: 'Proefomgeving' });
  };
  const LAZY = { timeout: 5000 };

  const inhoud: RouteObject[] = [{ path: '*', element: <h1>Inhoud</h1> }];

  it('shows a Feedback button between Opnieuw beginnen and the build line', async () => {
    vi.stubEnv('VITE_BUILD_SHA', '');
    vi.stubEnv('VITE_BUILD_RUN', '');
    const { route } = await laad('aan');
    toonMet(route, inhoud, '/inkomsten');

    const band = await bandNaLaden('Inhoud');
    const feedback = await within(band).findByRole('button', { name: 'Feedback' }, LAZY);
    const opnieuw = within(band).getByRole('button', { name: 'Opnieuw beginnen' });
    const build = within(band).getByText(/lokale build/);
    expect(
      opnieuw.compareDocumentPosition(feedback) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(feedback.compareDocumentPosition(build) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expectNoAxeViolations(band);
  });

  it.each([undefined, '', 'uit'])('has no Feedback button with VITE_FEEDBACK=%s', async (vlag) => {
    const { route } = await laad(vlag);
    toonMet(route, inhoud, '/inkomsten');

    const band = await bandNaLaden('Inhoud');
    expect(within(band).getByRole('button', { name: 'Opnieuw beginnen' })).toBeInTheDocument();
    // Give a lazy component the chance to appear, if there were one.
    await new Promise((klaar) => setTimeout(klaar, 50));
    expect(within(band).queryByRole('button', { name: 'Feedback' })).not.toBeInTheDocument();
  });

  // Review Focus 1: a tester whose page failed to load can still report it, from that page.
  it('is on the route error screen too, and sends the failing path', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    stuurFeedbackMock.mockResolvedValue({ nummer: 7 });
    const user = userEvent.setup();
    const { route, RouteFout } = await laad('aan');
    toonMet(
      route,
      [
        {
          errorElement: <RouteFout />,
          children: [
            {
              path: '/prognose',
              loader: () => {
                throw new Error('weg');
              },
              element: <h1>Uw belastingprognose</h1>,
            },
          ],
        },
      ],
      '/prognose'
    );

    const band = await bandNaLaden('Er ging iets mis');
    await user.click(await within(band).findByRole('button', { name: 'Feedback' }, LAZY));
    const dialoog = screen.getByRole('dialog', { name: 'Feedback geven' });
    await expectNoAxeViolations(document.body);

    await user.type(
      within(dialoog).getByRole('textbox', { name: 'Wat wilt u ons laten weten?' }),
      'De prognose laadt niet.'
    );
    await user.click(within(dialoog).getByRole('button', { name: 'Ik ben geen robot' }));
    await user.click(within(dialoog).getByRole('button', { name: 'Versturen' }));

    expect(
      await within(dialoog).findByText('Bedankt. Uw feedback is ontvangen onder nummer 7.')
    ).toBeInTheDocument();
    expect(stuurFeedbackMock).toHaveBeenCalledTimes(1);
    expect(stuurFeedbackMock.mock.calls[0]?.[0].context.pagina).toBe('/prognose');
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
    await toon();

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
    await toon();

    const band = await screen.findByRole('complementary', { name: 'Proefomgeving' });
    expect(within(band).getByRole('button', { name: 'Opnieuw beginnen' })).toBeInTheDocument();
    await expectNoAxeViolations(band);
  });

  it('starts a new sandbox session and goes to the start, reloading the content', async () => {
    const user = userEvent.setup();
    opgeslagen.set(SESSIE_SLEUTEL, '3f2b8c1e-5d4a-4b7e-9c2f-0a1b2c3d4e5f');
    const router = await toon('/inkomsten');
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

  it('keeps the shell while the first load runs, without axe violations', async () => {
    vi.stubEnv('VITE_SCENARIOS', 'aan');
    opgeslagen.set(SCENARIO_SLEUTEL, 'lhk-een');
    // A page whose loader has not answered yet: the first load is still running.
    const router = createMemoryRouter(
      [
        shellRoute([
          {
            path: '*',
            loader: () => new Promise<never>(() => {}),
            element: <h1>Inhoud</h1>,
          },
        ]),
      ],
      { initialEntries: ['/inkomsten'] }
    );
    render(<RouterProvider router={router} />);

    const inhoud = screen.getByRole('main');
    expect(within(inhoud).getByRole('status')).toHaveTextContent('Gegevens laden…');
    expect(screen.getByRole('link', { name: 'Naar de inhoud' })).toBeInTheDocument();
    const band = screen.getByRole('complementary', { name: 'Proefomgeving' });
    expect(within(band).getByRole('combobox', { name: 'Scenario:' })).toHaveValue('lhk-een');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.queryByText('Inhoud')).not.toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });
});
