// The shell as a layout route around the page routes. Its loader reads the chosen scenario
// (through the API client, outside rendering) on every navigation; after a change the switch
// navigates to the start, so the page and the switch show the new scenario. Ported from LVG's
// src/frame/kaderRoute.tsx.
import { Outlet, type RouteObject, useLoaderData } from 'react-router';

import { gekozenScenario } from '../api/client';
import { LaadKaart } from '../pages/KaartMetGegevens';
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
    // The first load of the document, until the first loaders answer: the shell (skip link,
    // band, header, footer) with a loading card in `main`. Pages defer their API calls, so this
    // lasts only as long as a loader's awaited part. The scenario is read here, when the routes
    // are made at start-up, not while rendering.
    hydrateFallbackElement: (
      <Shell scenario={gekozenScenario()}>
        <LaadKaart />
      </Shell>
    ),
    element: <ShellLayout />,
    children,
  };
}
