// Screen 8, Uw volgende stap (`/volgende-stap`; spec, "8. Uw volgende stap", after wireframe 08).
// Data: GET /prognoses/2026 (section `acties`). The API asks the rule engine for it, so without
// Operaton the card shows the API's 503 (`De berekening is nu niet beschikbaar`, spec "Shared
// states") under the H1. The step and the H1 show at once; the cards follow the data
// (KaartMetGegevens).
//
// What is the API's: every action, in its order, with its title, text, link text and address,
// in every status. `Terug naar het begin` → `/` is the link of the action `bereken-later-opnieuw`
// (contract 1.4.0, deviation agreed 11 December 2026, Task 32), so the page chooses no action and
// no link by type or status. What is the page's: the H1 and the closing sentence.
//
// The last step of the journey (owner's decision of 11 December 2026, one route): `‹ Vorige stap`
// leads to `/scenarios` and there is no `Volgende stap`, as no button on this page leads to a
// next step (`Terug naar het begin` is the start, not step 9).
import { LuxParagraph } from '@lux-design-system/components-react';
import { useLoaderData } from 'react-router';

import { getPrognose } from '../api/operaties';
import type { Prognose } from '../api/schemas';
import { PageTitle } from '../components/PageTitle';
import { Acties } from '../features/volgendeStap/Acties';
import { RegelversieMelding } from '../features/regelversies/RegelversieMelding';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import { stapVan } from './stappen';

const TITEL = 'Uw volgende stap';
const SLOT = 'De Persoonlijke Assistent verandert zelf niets. U beslist wat u doet.';

type Gegevens = { prognose: Promise<Prognose> | Prognose };

export function volgendeStapLoader(): Gegevens {
  return { prognose: uitgesteld(getPrognose()) };
}

export function VolgendeStapPage() {
  const { prognose } = useLoaderData<Gegevens>();
  return (
    <>
      <PageTitle titel={TITEL} stap={stapVan('/volgende-stap')} />
      <KaartMetGegevens gegevens={prognose}>
        {(data) => (
          <>
            <RegelversieMelding regelversie={data.spoor.regelversie} />
            <Acties acties={data.acties} />
          </>
        )}
      </KaartMetGegevens>
      <LuxParagraph>{SLOT}</LuxParagraph>
    </>
  );
}
