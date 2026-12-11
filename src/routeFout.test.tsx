// @vitest-environment jsdom
// The route error screen, mounted as in src/routes.tsx. Next to routes.test.tsx, because it needs
// the shell, which tests under src/pages/ may not import.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from './api/client';
import { shellRoute } from './shell/shellRoute';
import { expectNoAxeViolations } from './test/axe';
import { verbodenFetch } from './test/render';
import { RouteFout } from './pages/RouteFout';

// The same mounting as src/routes.tsx: a pathless error child inside the shell route. `/start`
// and `/inkomen` let a test arrive at a failing page by navigation.
const toon = (loader: () => unknown, pad = '/prognose') => {
  const router = createMemoryRouter(
    [
      shellRoute([
        {
          errorElement: <RouteFout />,
          children: [
            { path: '/start', element: <h1>Start</h1> },
            { path: '/prognose', loader, element: <h1>Uw belastingprognose</h1> },
            { path: '/inkomen', loader, element: <h1>Uw verwachte inkomen</h1> },
          ],
        },
      ]),
    ],
    { initialEntries: [pad] }
  );
  render(<RouterProvider router={router} />);
  return router;
};

const operatonWeg = new ApiError({
  status: 503,
  title: 'De berekening is nu niet beschikbaar',
  burgerActie: 'Probeer het over een paar minuten opnieuw.',
});

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
  // React Router logs a loader's error to the console; the test asserts the screen instead.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('RouteFout', () => {
  it("shows the API's title as the H1 and its burgerActie, inside the shell", async () => {
    toon(() => {
      throw operatonWeg;
    });

    const kop = await screen.findByRole('heading', {
      level: 1,
      name: 'De berekening is nu niet beschikbaar',
    });
    // PageTitle sets the title in an effect after the H1 is committed: wait for it.
    await waitFor(() =>
      expect(document.title).toBe('De berekening is nu niet beschikbaar - Persoonlijke Assistent')
    );
    // The first load of the document: focus stays at the top, before the skip link. The title is
    // set in the same effect that would move focus, so this check runs after that effect.
    expect(kop).not.toHaveFocus();
    const inhoud = screen.getByRole('main');
    expect(within(inhoud).getByRole('heading', { level: 1 })).toBe(kop);
    expect(within(inhoud).getByText('Probeer het over een paar minuten opnieuw.')).toBeVisible();
    expect(within(inhoud).getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();

    // The shell stays: skip link, band, header and footer.
    expect(screen.getByRole('link', { name: 'Naar de inhoud' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Proefomgeving' })).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('shows "Er ging iets mis" for an error that is not an API problem', async () => {
    toon(() => {
      throw new Error('kapot');
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Er ging iets mis' })
    ).toBeInTheDocument();
    expect(screen.getByText('Probeer het later opnieuw.')).toBeInTheDocument();
    expect(screen.queryByText('kapot')).not.toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('runs the loader again on "Probeer opnieuw" and shows the page once it succeeds', async () => {
    const user = userEvent.setup();
    const loader = vi
      .fn<() => null>()
      .mockImplementationOnce(() => {
        throw operatonWeg;
      })
      .mockImplementation(() => null);
    toon(loader);

    await user.click(await screen.findByRole('button', { name: 'Probeer opnieuw' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Uw belastingprognose' })
    ).toBeInTheDocument();
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('moves focus to the error H1 after navigation, also from one failing page to the next', async () => {
    const router = toon(() => {
      throw operatonWeg;
    }, '/start');
    await screen.findByRole('heading', { level: 1, name: 'Start' });

    await act(() => router.navigate('/prognose'));

    const kop = await screen.findByRole('heading', {
      level: 1,
      name: 'De berekening is nu niet beschikbaar',
    });
    expect(kop).toHaveFocus();

    // The next page fails with the same title: focus moves to its H1 again.
    screen.getByRole('button', { name: 'Probeer opnieuw' }).focus();
    await act(() => router.navigate('/inkomen'));

    expect(router.state.location.pathname).toBe('/inkomen');
    expect(
      screen.getByRole('heading', { level: 1, name: 'De berekening is nu niet beschikbaar' })
    ).toHaveFocus();
  });
});
