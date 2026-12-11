// The route table of the spec ("Information architecture"), inside the shell. Loaders fetch
// through src/api/ and return the calls as un-awaited promises, each wrapped in `uitgesteld()`
// (src/pages/KaartMetGegevens.tsx) so a call that fails before its card renders is no unhandled
// rejection; the page's cards resolve them with KaartMetGegevens. Pages only present what they
// get. The pages of Part 6 not built yet are stubs with their H1 (and their step) until their
// own task replaces them.
import type { RouteObject } from 'react-router';

import { AccountPage } from './pages/AccountPage';
import { NietGevondenPage } from './pages/NietGevondenPage';
import { RouteFout } from './pages/RouteFout';
import { SituatiePage, situatieLoader } from './pages/SituatiePage';
import { StartPage } from './pages/StartPage';
import { StubPagina } from './pages/StubPagina';
import { shellRoute } from './shell/shellRoute';

// Every page of the information architecture.
const paginas: RouteObject[] = [
  { path: '/', element: <StartPage /> },
  { path: '/situatie', loader: situatieLoader, element: <SituatiePage /> },
  {
    path: '/inkomsten',
    element: <StubPagina titel="Deze inkomsten hebben we gevonden" stap="/inkomsten" />,
  },
  { path: '/inkomsten/toevoegen', element: <StubPagina titel="Inkomsten toevoegen" /> },
  {
    path: '/loonheffingskorting',
    element: <StubPagina titel="Controleer uw loonheffingskorting" stap="/loonheffingskorting" />,
  },
  // The real H1 names the payer (`Loonheffingskorting bij [naam]`), from the API.
  {
    path: '/loonheffingskorting/:bronId',
    element: <StubPagina titel="Loonheffingskorting opgeven" />,
  },
  { path: '/inkomen', element: <StubPagina titel="Uw verwachte inkomen" stap="/inkomen" /> },
  { path: '/prognose', element: <StubPagina titel="Uw belastingprognose" stap="/prognose" /> },
  { path: '/uitleg', element: <StubPagina titel="Uw belasting uitgelegd" stap="/uitleg" /> },
  {
    path: '/uitleg/gegevens-en-regels',
    element: <StubPagina titel="Gebruikte gegevens en regels" />,
  },
  {
    path: '/scenarios',
    element: <StubPagina titel="Wat gebeurt er als u uw situatie aanpast?" stap="/scenarios" />,
  },
  {
    path: '/volgende-stap',
    element: <StubPagina titel="Uw volgende stap" stap="/volgende-stap" />,
  },
  { path: '/account', element: <AccountPage /> },
  { path: '*', element: <NietGevondenPage /> },
];

// A failing loader shows RouteFout in place of its page, inside the shell (plan, Task 22).
export const routes: RouteObject[] = [
  shellRoute([{ errorElement: <RouteFout />, children: paginas }]),
];
