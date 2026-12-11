// Screen 1b, Uw persoonlijke situatie (`/situatie`; spec, "1b. Uw persoonlijke situatie"). Data:
// GET /situatie. The step and the H1 show at once; the cards follow the data
// (KaartMetGegevens). The rule texts (F01, F02, or the fallback when the rule engine is not
// available), the scope outcome and the actions are the API's; the other copy is the page's.
// Out of scope (`binnenScope: false`) the page shows the API's reason as a warning and its
// actions instead of the step button; while the outcome is unknown (no `binnenScope`) the button
// stays (contract, getSituatie).
import { LuxParagraph } from '@lux-design-system/components-react';
import { useLoaderData } from 'react-router';

import { getSituatie } from '../api/operaties';
import type { Situatie } from '../api/schemas';
import { ActieKaart } from '../components/ActieKaart';
import { KnopLink } from '../components/KnopLink';
import { PageTitle } from '../components/PageTitle';
import {
  PersoonsGegevens,
  type PersoonsGegevensTeksten,
} from '../features/situatie/PersoonsGegevens';
import { RegelUitleg } from '../features/situatie/RegelUitleg';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import { stapVan } from './stappen';
import { useVolgendeStap } from './volgendeStap';

const TITEL = 'Uw persoonlijke situatie';
const INLEIDING =
  'Deze gegevens bepalen hoe we uw belasting berekenen. We hebben ze opgehaald bij de organisaties die ze bijhouden.';
const UITLEG_TITEL = 'Wat betekent dit voor de berekening?';
const VOLGENDE = 'Naar uw inkomsten';

/**
 * Where the step button leads, also for `Volgende stap`: none out of scope, where the API's
 * actions replace the button.
 */
const volgendeVan = (data: Situatie) => (data.binnenScope === false ? undefined : '/inkomsten');

const GEGEVENS: PersoonsGegevensTeksten = {
  geboortedatum: 'Geboortedatum',
  aow: 'AOW',
  fiscalePartner: 'Fiscale partner',
  woonland: 'Woonland voor de belasting',
  ja: 'Ja',
  nee: 'Nee',
  // Owner's decision of 11 December 2026 (Task 25); in the owner's B1 review.
  nietBekend: 'Niet bekend',
  aowSinds: (datum) => `Ja, sinds ${datum}`,
  bron: (bron, peildatum) => `Bron: ${bron} · peildatum ${peildatum}`,
  contact:
    'Klopt een gegeven niet? Neem dan contact op met de organisatie die het bijhoudt. Wij kunnen het niet voor u veranderen.',
};

type Gegevens = { situatie: Promise<Situatie> | Situatie };

export function situatieLoader(): Gegevens {
  return { situatie: uitgesteld(getSituatie()) };
}

export function SituatiePage() {
  const { situatie } = useLoaderData<Gegevens>();
  const volgende = useVolgendeStap(situatie, volgendeVan);
  return (
    <>
      <PageTitle titel={TITEL} stap={{ ...stapVan('/situatie'), volgende }} />
      <LuxParagraph appearance="lead">{INLEIDING}</LuxParagraph>
      <KaartMetGegevens gegevens={situatie}>
        {(data) => {
          const buitenScope = data.binnenScope === false;
          const naar = volgendeVan(data);
          return (
            <>
              <PersoonsGegevens persoon={data.persoon} tekst={GEGEVENS} />
              <RegelUitleg titel={UITLEG_TITEL} uitleg={data.uitleg} buitenScope={buitenScope} />
              {data.acties.map((actie) => (
                <ActieKaart
                  key={actie.type}
                  titel={actie.titel}
                  tekst={actie.tekst}
                  linkTekst={actie.linkTekst}
                  href={actie.href}
                />
              ))}
              {naar !== undefined && (
                <div>
                  <KnopLink naar={naar}>{VOLGENDE}</KnopLink>
                </div>
              )}
            </>
          );
        }}
      </KaartMetGegevens>
    </>
  );
}
