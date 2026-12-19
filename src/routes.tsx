// The route table of the spec ("Information architecture"), inside the shell. Loaders fetch
// through src/api/ and return the calls as un-awaited promises, each wrapped in `uitgesteld()`
// (src/pages/KaartMetGegevens.tsx) so a call that fails before its card renders is no unhandled
// rejection; the page's cards resolve them with KaartMetGegevens. Pages only present what they
// get. A page with a form posts it to its route's action, which calls src/api/ and returns what
// the API answered.
import type { RouteObject } from 'react-router';

import { AccountPage } from './pages/AccountPage';
import { GegevensEnRegelsPage, gegevensEnRegelsLoader } from './pages/GegevensEnRegelsPage';
import { inkomenLoader, InkomenPage } from './pages/InkomenPage';
import {
  inkomstenAction,
  inkomstenLoader,
  inkomstenOpnieuwLaden,
  InkomstenPage,
} from './pages/InkomstenPage';
import { InkomstenToevoegenPage, lijfrenteAction } from './pages/InkomstenToevoegenPage';
import {
  lhkOpgevenAction,
  lhkOpgevenLoader,
  lhkOpgevenOpnieuwLaden,
  LhkOpgevenPage,
} from './pages/LhkOpgevenPage';
import {
  loonheffingskortingLoader,
  LoonheffingskortingPage,
} from './pages/LoonheffingskortingPage';
import { NietGevondenPage } from './pages/NietGevondenPage';
import { prognoseLoader, PrognosePage } from './pages/PrognosePage';
import { regelversiesLoader, RegelversiesPage } from './pages/RegelversiesPage';
import { RouteFout } from './pages/RouteFout';
import { scenariosLoader, ScenariosPage } from './pages/ScenariosPage';
import { SituatiePage, situatieLoader } from './pages/SituatiePage';
import { StartPage } from './pages/StartPage';
import { UitlegPage, uitlegLoader } from './pages/UitlegPage';
import { volgendeStapLoader, VolgendeStapPage } from './pages/VolgendeStapPage';
import { shellRoute } from './shell/shellRoute';

// Every page of the information architecture.
const paginas: RouteObject[] = [
  { path: '/', element: <StartPage /> },
  { path: '/situatie', loader: situatieLoader, element: <SituatiePage /> },
  {
    path: '/inkomsten',
    loader: inkomstenLoader,
    action: () => inkomstenAction(),
    shouldRevalidate: inkomstenOpnieuwLaden,
    element: <InkomstenPage />,
  },
  {
    path: '/inkomsten/toevoegen',
    action: async ({ request }) => lijfrenteAction(await request.formData()),
    element: <InkomstenToevoegenPage />,
  },
  {
    path: '/loonheffingskorting',
    loader: loonheffingskortingLoader,
    element: <LoonheffingskortingPage />,
  },
  // The H1 names the payer, so this loader awaits the source's row (src/pages/LhkOpgevenPage.tsx).
  {
    path: '/loonheffingskorting/:bronId',
    loader: ({ params }) => lhkOpgevenLoader(params.bronId ?? ''),
    action: async ({ params, request }) =>
      lhkOpgevenAction(params.bronId ?? '', await request.formData()),
    shouldRevalidate: lhkOpgevenOpnieuwLaden,
    element: <LhkOpgevenPage />,
  },
  { path: '/inkomen', loader: inkomenLoader, element: <InkomenPage /> },
  { path: '/prognose', loader: prognoseLoader, element: <PrognosePage /> },
  { path: '/uitleg', loader: uitlegLoader, element: <UitlegPage /> },
  {
    path: '/uitleg/gegevens-en-regels',
    loader: gegevensEnRegelsLoader,
    element: <GegevensEnRegelsPage />,
  },
  {
    path: '/uitleg/regelversies',
    loader: ({ request }) => regelversiesLoader(request),
    element: <RegelversiesPage />,
  },
  {
    path: '/scenarios',
    loader: ({ request }) => scenariosLoader(request),
    element: <ScenariosPage />,
  },
  { path: '/volgende-stap', loader: volgendeStapLoader, element: <VolgendeStapPage /> },
  { path: '/account', element: <AccountPage /> },
  { path: '*', element: <NietGevondenPage /> },
];

// A failing loader shows RouteFout in place of its page, inside the shell (plan, Task 22).
export const routes: RouteObject[] = [
  shellRoute([{ errorElement: <RouteFout />, children: paginas }]),
];
