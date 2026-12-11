// Renders components and pages inside a memory router, for those that link to routes.
//
// By default the page is shown as reached by navigation, as in the journey: React Router gives
// the document's first history entry the key `default`, and PageTitle leaves focus alone there
// (the first load of the document). `eersteLading: true` renders that first load instead.
import { render, type RenderResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
  type ActionFunction,
  createMemoryRouter,
  type LoaderFunctionArgs,
  Outlet,
  RouterProvider,
  type ShouldRevalidateFunction,
} from 'react-router';

import { Hoofdinhoud } from '../shell/Hoofdinhoud';

const NA_NAVIGATIE = 'na-navigatie';

// A path may carry a search (`/scenarios?instantie=b-7m2x`).
function ingang(pad: string, state: unknown, eersteLading: boolean) {
  const [pathname = pad, zoek] = pad.split('?');
  const plek = { pathname, search: zoek === undefined ? '' : `?${zoek}`, state };
  return eersteLading ? plek : { ...plek, key: NA_NAVIGATIE };
}

export function renderMetRouter(
  ui: ReactNode,
  pad = '/',
  { eersteLading = false }: { eersteLading?: boolean } = {}
): RenderResult {
  const router = createMemoryRouter([{ path: '*', element: ui }], {
    initialEntries: [ingang(pad, null, eersteLading)],
  });
  return render(<RouterProvider router={router} />);
}

/**
 * Renders a page on its route, inside the shell's content column (`main`) as in the app, with the
 * given loader data. Other paths render a placeholder, so tests can follow links.
 *
 * For a page whose loader defers its data (src/pages/KaartMetGegevens.tsx), put the state to test
 * in `data`: `wachtendeGegevens()` for loading (resolve it to fill the cards), `mislukteGegevens()`
 * for a card's error state, `Promise.resolve(…)` or the value itself for filled. `loader` replaces
 * `data` when each call should answer differently, as after `Probeer opnieuw` or a GET form.
 */
export function renderPagina(opties: {
  patroon: string;
  pad: string;
  data?: unknown;
  /** It gets the request, for a page whose loader reads the URL's search. */
  loader?: (args: LoaderFunctionArgs) => unknown;
  element: ReactNode;
  /** The route's action, for a page with a form, and when to load the data again after it. */
  action?: ActionFunction;
  shouldRevalidate?: ShouldRevalidateFunction;
  /** Navigation state, as another page passes it with `navigate(…, { state })`. */
  state?: unknown;
  /** Render the document's first load, where focus stays at the top. */
  eersteLading?: boolean;
  /** The route's error screen, for a page whose loader awaits a call that can fail. */
  errorElement?: ReactNode;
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
          {
            path: opties.patroon,
            loader: opties.loader ?? (() => opties.data ?? null),
            action: opties.action,
            shouldRevalidate: opties.shouldRevalidate,
            errorElement: opties.errorElement,
            element: opties.element,
          },
          { path: '*', element: <p>Andere pagina</p> },
        ],
      },
    ],
    { initialEntries: [ingang(opties.pad, opties.state, opties.eersteLading ?? false)] }
  );
  render(<RouterProvider router={router} />);
  return router;
}

/** Data that has not arrived yet: the page shows its loading state until a test settles it. */
export function wachtendeGegevens<T>(): {
  promise: Promise<T>;
  resolve: (waarde: T) => void;
  reject: (fout: Error) => void;
} {
  let resolve!: (waarde: T) => void;
  let reject!: (fout: Error) => void;
  const promise = new Promise<T>((ja, nee) => {
    resolve = ja;
    reject = nee;
  });
  // Rejected before a page awaits it is not an unhandled rejection.
  promise.catch(() => {});
  return { promise, resolve, reject };
}

/** Data whose request failed with `fout`, such as an ApiError: the card shows its error state. */
export function mislukteGegevens(fout: Error): Promise<never> {
  const promise = Promise.reject(fout);
  promise.catch(() => {});
  return promise;
}

/** Makes any fetch fail the test: components and pages never fetch themselves. */
export const verbodenFetch = (): never => {
  throw new Error('A component called fetch');
};
