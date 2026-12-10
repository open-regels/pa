// What a page shows when its loader fails (spec, "Shared states"; owner's decision of
// 10 December 2026, Task 22): the API's title as the H1, what the citizen can do (burgerActie),
// and `Probeer opnieuw`, which runs the loaders again. It is the errorElement of a pathless route
// inside the shell, so the skip link, band, header and footer stay. Ported from LVG's
// src/pages/RouteFout.tsx, without its 404 mapping to the not-found page: the API's own title
// says what was not found.
import { useRevalidator, useRouteError } from 'react-router';

import { ApiError } from '../api/client';
import { ContentCard } from '../components/ContentCard';
import { ErrorState } from '../components/ErrorState';
import { PageTitle } from '../components/PageTitle';

// NOT IN THE SPEC: LVG's wording for an error that is not an API problem, pending the owner's B1
// review (plan, Task 22, "error screen").
const TITEL = 'Er ging iets mis';
const LATER_OPNIEUW = 'Probeer het later opnieuw.';

export function RouteFout() {
  const fout = useRouteError();
  const revalidator = useRevalidator();
  const probleem = fout instanceof ApiError ? fout : undefined;

  return (
    <>
      <PageTitle titel={probleem?.title ?? TITEL} />
      <ContentCard>
        <ErrorState
          burgerActie={probleem?.burgerActie ?? LATER_OPNIEUW}
          opnieuwTekst="Probeer opnieuw"
          onOpnieuw={() => void revalidator.revalidate()}
        />
      </ContentCard>
    </>
  );
}
