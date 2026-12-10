// What a page shows when its loader fails (spec, "Shared states"; owner's decision of
// 10 December 2026, Task 22): the API's title as the H1, what the citizen can do (burgerActie),
// and `Probeer opnieuw`, which runs the loaders again. It is the errorElement of a pathless route
// inside the shell, so the skip link, band, header and footer stay. Ported from LVG's
// src/pages/RouteFout.tsx, without its 404 mapping to the not-found page: the API's own title
// says what was not found. An error that is not the API's gets the general texts of
// src/api/teksten.ts (not in the spec; listed there for the owner's B1 review).
import { useRevalidator, useRouteError } from 'react-router';

import { voorDeBurger } from '../api/client';
import { ContentCard } from '../components/ContentCard';
import { ErrorState } from '../components/ErrorState';
import { PageTitle } from '../components/PageTitle';

export function RouteFout() {
  const { titel, burgerActie } = voorDeBurger(useRouteError());
  const revalidator = useRevalidator();

  return (
    <>
      <PageTitle titel={titel} />
      <ContentCard>
        <ErrorState
          burgerActie={burgerActie}
          opnieuwTekst="Probeer opnieuw"
          onOpnieuw={() => void revalidator.revalidate()}
        />
      </ContentCard>
    </>
  );
}
