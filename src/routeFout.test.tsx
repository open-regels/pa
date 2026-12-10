// @vitest-environment jsdom
// The route error screen, mounted as in src/routes.tsx. Next to routes.test.tsx, because it needs
// the shell, which tests under src/pages/ may not import.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from './api/client';
import { shellRoute } from './shell/shellRoute';
import { expectNoAxeViolations } from './test/axe';
import { verbodenFetch } from './test/render';
import { RouteFout } from './pages/RouteFout';

// The same mounting as src/routes.tsx: a pathless error child inside the shell route.
const toon = (loader: () => unknown) => {
  const router = createMemoryRouter(
    [
      shellRoute([
        {
          errorElement: <RouteFout />,
          children: [{ path: '/prognose', loader, element: <h1>Uw belastingprognose</h1> }],
        },
      ]),
    ],
    { initialEntries: ['/prognose'] }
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
    expect(kop).toHaveFocus();
    expect(document.title).toBe('De berekening is nu niet beschikbaar - Persoonlijke Assistent');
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
});
