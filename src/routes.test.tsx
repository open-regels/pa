// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getDocumentTitle } from './lib/siteInfo';
import { RouteFout } from './pages/RouteFout';
import { STAPPEN } from './pages/stappen';
import { routes } from './routes';
import { expectNoAxeViolations } from './test/axe';
import { contractExamples } from './test/contractExamples';
import { verbodenFetch } from './test/render';

const toon = (pad: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [pad] });
  render(<RouterProvider router={router} />);
  return router;
};

const ACCOUNT_TEKST =
  'In deze proefversie logt u niet in. U ziet de gegevens van een voorbeeldpersoon, niet uw eigen gegevens. Wat u invult, bewaren we alleen zolang dit tabblad open is. Met Opnieuw beginnen wist u alles wat u hebt ingevuld.';

beforeEach(() => {
  // The stub pages and the shell fetch nothing. A page with data (/situatie) fails its call
  // here and shows the card's error state; these tests look at its H1 and step only.
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('routes', () => {
  // The spec's "Information architecture", each route with its H1 (spec, "Page designs").
  it.each([
    ['/', 'Krijg inzicht in uw belasting over 2026'],
    ['/situatie', 'Uw persoonlijke situatie'],
    ['/inkomsten', 'Deze inkomsten hebben we gevonden'],
    ['/inkomsten/toevoegen', 'Inkomsten toevoegen'],
    ['/loonheffingskorting', 'Controleer uw loonheffingskorting'],
    ['/inkomen', 'Uw verwachte inkomen'],
    ['/prognose', 'Uw belastingprognose'],
    ['/uitleg', 'Uw belasting uitgelegd'],
    ['/uitleg/gegevens-en-regels', 'Gebruikte gegevens en regels'],
    ['/uitleg/regelversies', 'Versies van de rekenregels'],
    ['/scenarios', 'Wat gebeurt er als u uw situatie aanpast?'],
    ['/volgende-stap', 'Uw volgende stap'],
    ['/account', 'Mijn account'],
    ['/bestaat-niet', 'Deze pagina bestaat niet'],
  ])('shows %s with its H1 inside the shell', async (pad, titel) => {
    toon(pad);

    const kop = await screen.findByRole('heading', { level: 1, name: titel });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(screen.getByRole('main')).getByRole('heading', { level: 1 })).toBe(kop);
    expect(screen.getByRole('complementary', { name: 'Proefomgeving' })).toBeInTheDocument();
  });

  // The step pages 1b to 8 show their step above the H1 and link to the step before.
  it.each([
    ['/situatie', 'Stap 1 van 8: Persoonlijke situatie', '/'],
    ['/inkomsten', 'Stap 2 van 8: Inkomstenbronnen', '/situatie'],
    ['/loonheffingskorting', 'Stap 3 van 8: Inkomsten en inhoudingen controleren', '/inkomsten'],
    ['/inkomen', 'Stap 4 van 8: Jaarprognose', '/loonheffingskorting'],
    ['/prognose', 'Stap 5 van 8: Belastingprognose', '/inkomen'],
    ['/uitleg', 'Stap 6 van 8: Uitleg berekening', '/prognose'],
    // Screen 6b belongs to step 6; its way back is screen 6 (Task 30).
    ['/uitleg/gegevens-en-regels', 'Stap 6 van 8: Uitleg berekening', '/uitleg'],
    // Screen 6c too; its way back is screen 6b.
    ['/uitleg/regelversies', 'Stap 6 van 8: Uitleg berekening', '/uitleg/gegevens-en-regels'],
    ['/scenarios', "Stap 7 van 8: Scenario's", '/uitleg'],
    ['/volgende-stap', 'Stap 8 van 8: Vervolgstappen', '/scenarios'],
  ])('shows the step of %s', async (pad, stap, vorige) => {
    toon(pad);

    expect(await screen.findByText(stap)).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Vorige stap' })
    ).toHaveAttribute('href', vorige);
  });

  it('puts every page under the error screen, inside the shell', () => {
    const [shell] = routes;
    expect(shell?.id).toBe('shell');
    expect(shell?.children).toHaveLength(1);
    const [foutGrens] = shell?.children ?? [];
    expect(foutGrens?.path).toBeUndefined();
    expect(foutGrens?.errorElement).toEqual(<RouteFout />);
    expect(foutGrens?.children?.map((route) => route.path)).toContain('*');
  });

  it('has eight steps, numbered in order', () => {
    expect(STAPPEN.map(({ nummer }) => nummer)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it.each([
    '/',
    '/inkomsten/toevoegen',
    '/loonheffingskorting/b-p4tz',
    '/account',
    '/bestaat-niet',
  ])('shows no step on %s', async (pad) => {
    toon(pad);

    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(/^Stap \d van 8/)).not.toBeInTheDocument();
  });

  it("shows the spec's copy on Mijn account", async () => {
    toon('/account');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mijn account' })
    ).toBeInTheDocument();
    expect(screen.getByText(ACCOUNT_TEKST)).toBeInTheDocument();
    // The title is set in an effect after the H1 renders: wait for it rather than assume it.
    await waitFor(() => expect(document.title).toBe('Mijn account - Persoonlijke Assistent'));
    await expectNoAxeViolations(document.body);
  });

  it('shows "Deze pagina bestaat niet" for an unknown path, with a way back to the start', async () => {
    toon('/nl/wonen');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Deze pagina bestaat niet' })
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Naar het begin' })
    ).toHaveAttribute('href', '/');
    await expectNoAxeViolations(document.body);
  });

  it('has no axe violations on a step page', async () => {
    toon('/inkomsten');

    await screen.findByRole('heading', { level: 1 });
    await expectNoAxeViolations(document.body);
  });

  it('leaves focus at the top of the document on the first load', async () => {
    toon('/inkomsten');

    const kop = await screen.findByRole('heading', { level: 1 });
    // The title is set in the same effect that would move focus: once it is there, the effect has
    // run, so the focus checks below are not vacuous.
    await waitFor(() => expect(document.title).toBe(getDocumentTitle(kop.textContent ?? '')));
    expect(kop).not.toHaveFocus();
    expect(document.activeElement).toBe(document.body);
  });

  it('moves focus to the new H1 after navigation', async () => {
    const user = userEvent.setup();
    const router = toon('/');
    const start = await screen.findByRole('heading', {
      level: 1,
      name: 'Krijg inzicht in uw belasting over 2026',
    });
    expect(start).not.toHaveFocus();

    await user.click(screen.getByRole('link', { name: 'Mijn account' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Mijn account' })).toHaveFocus();
    expect(router.state.location.pathname).toBe('/account');
  });
});

// Screen 3b awaits the source's row (GET /loonheffingskorting/{bronId}, no rule engine) before
// it shows, because its H1 names the payer. Its errors are route-level: RouteFout, in the shell.
describe('route /loonheffingskorting/:bronId', () => {
  const antwoord = (status: number, body: unknown, type = 'application/json') =>
    vi.fn<(url: string) => Promise<Response>>(() =>
      Promise.resolve(
        new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } })
      )
    );

  it('shows the payer from GET /loonheffingskorting/{bronId} in the H1, inside the shell', async () => {
    const rij = contractExamples('getLoonheffingskorting', 200)['recycle-steel-onbekend'];
    const fetch = antwoord(200, rij);
    vi.stubGlobal('fetch', fetch);
    toon('/loonheffingskorting/b-p4tz');

    const kop = await screen.findByRole('heading', {
      level: 1,
      name: 'Loonheffingskorting bij Recycle Steel BV',
    });
    expect(within(screen.getByRole('main')).getByRole('heading', { level: 1 })).toBe(kop);
    expect(screen.getByLabelText('Weet ik niet')).toBeChecked();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/v1/loonheffingskorting/b-p4tz']);
  });

  it("shows the API's 404 title as the H1 for an unknown source, inside the shell", async () => {
    const probleem = contractExamples('getLoonheffingskorting', 404).bron;
    vi.stubGlobal('fetch', antwoord(404, probleem, 'application/problem+json'));
    toon('/loonheffingskorting/b-nope');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Niet gevonden' })
    ).toBeInTheDocument();
    expect(screen.getByText('Ga terug en probeer het opnieuw.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Proefomgeving' })).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('shows the error screen with its title as H1 when the row cannot be loaded', async () => {
    toon('/loonheffingskorting/b-p4tz');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Geen verbinding' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Proefomgeving' })).toBeInTheDocument();
  });
});
