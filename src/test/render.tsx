// Renders components and pages inside a memory router, for those that link to routes.
import { render, type RenderResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';

import { Hoofdinhoud } from '../shell/Hoofdinhoud';

export function renderMetRouter(ui: ReactNode, pad = '/'): RenderResult {
  const router = createMemoryRouter([{ path: '*', element: ui }], { initialEntries: [pad] });
  return render(<RouterProvider router={router} />);
}

/**
 * Renders a page on its route, inside the shell's content column (`main`) as in the app, with the
 * given loader data. Other paths render a placeholder, so tests can follow links.
 */
export function renderPagina(opties: {
  patroon: string;
  pad: string;
  data: unknown;
  element: ReactNode;
  /** Navigation state, as another page passes it with `navigate(…, { state })`. */
  state?: unknown;
}): ReturnType<typeof createMemoryRouter> {
  const router = createMemoryRouter(
    [
      {
        element: (
          <Hoofdinhoud>
            <Outlet />
          </Hoofdinhoud>
        ),
        children: [
          { path: opties.patroon, loader: () => opties.data, element: opties.element },
          { path: '*', element: <p>Andere pagina</p> },
        ],
      },
    ],
    { initialEntries: [{ pathname: opties.pad, state: opties.state }] }
  );
  render(<RouterProvider router={router} />);
  return router;
}

/** Makes any fetch fail the test: components and pages never fetch themselves. */
export const verbodenFetch = (): never => {
  throw new Error('A component called fetch');
};
