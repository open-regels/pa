// The shell as a layout route around the page routes. Its loader reads the chosen scenario
// (through the API client, outside rendering) on every navigation; after a change the switch
// navigates to the start, so the page and the switch show the new scenario. Ported from LVG's
// src/frame/kaderRoute.tsx.
import { Outlet, type RouteObject, useLoaderData } from 'react-router';

import { gekozenScenario } from '../api/client';
import { LoadState } from '../components/LoadState';
import { Shell } from './Shell';

function ShellLayout() {
  const { scenario } = useLoaderData<{ scenario: string }>();
  return (
    <Shell scenario={scenario}>
      <Outlet />
    </Shell>
  );
}

export function shellRoute(children: RouteObject[]): RouteObject {
  return {
    id: 'shell',
    loader: () => ({ scenario: gekozenScenario() }),
    // Read again on every navigation, so the switch shows the scenario just chosen.
    shouldRevalidate: () => true,
    // Until the first loaders finish nothing else can render, the shell included.
    hydrateFallbackElement: (
      <main>
        <LoadState tekst="Gegevens laden…" />
      </main>
    ),
    element: <ShellLayout />,
    children,
  };
}
