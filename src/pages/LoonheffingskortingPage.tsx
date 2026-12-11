// Screen 3, Controleer uw loonheffingskorting (`/loonheffingskorting`; spec, "3. Controleer uw
// loonheffingskorting", after wireframe 03). Data: GET /loonheffingskorting. The step, the H1 and
// the question show at once; the rows follow the data (KaartMetGegevens), so after 3b saved an
// answer the page shows `Gegevens laden…` until the new rows arrive, never the old ones.
//
// The rows, their status, who delivered it (`herkomst`, `peildatum`), the sentence of an ONBEKEND
// row and the F11 signal with its texts are the API's. The page's own copy: the question, the
// origin lines, the link texts, the closing sentence and the button. The link reads `Opgeven` for
// a row whose status the API gives as ONBEKEND and `Wijzigen` otherwise (spec 3): how the page
// words the link for a status the API decided; the contract offers no link text of its own.
import { LuxParagraph } from '@lux-design-system/components-react';
import { useLoaderData } from 'react-router';

import { listLoonheffingskorting } from '../api/operaties';
import type { Loonheffingskorting } from '../api/schemas';
import { KnopLink } from '../components/KnopLink';
import { PageTitle } from '../components/PageTitle';
import { LhkRegel, type LhkRegelTeksten } from '../features/loonheffingskorting/LhkRegel';
import { LhkSignaal } from '../features/loonheffingskorting/LhkSignaal';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import styles from './LoonheffingskortingPage.module.scss';
import { stapVan } from './stappen';
import { STATUS_TEKST } from './statusTeksten';
import { useVolgendeStap } from './volgendeStap';

const TITEL = 'Controleer uw loonheffingskorting';
const VRAAG = 'Wordt de loonheffingskorting bij deze instanties toegepast?';
const NIETS_VERANDEREN =
  'Wij veranderen niets bij de instanties. Wilt u de korting ergens uitzetten? Dat ziet u in de laatste stap.';
const VERDER = 'Klopt, ga verder';
const VOLGENDE = '/inkomen';

/** Where the button leads, also for `Volgende stap`: shown with the rows, as the button is. */
const volgendeVan = () => VOLGENDE;

const REGEL: LhkRegelTeksten = {
  label: (status) => STATUS_TEKST[status],
  volgens: (uitvoerder, peildatum) =>
    peildatum === undefined
      ? `Volgens ${uitvoerder}`
      : `Volgens ${uitvoerder} · peildatum ${peildatum}`,
  doorU: 'Door u opgegeven',
  link: (status) => (status === 'ONBEKEND' ? 'Opgeven' : 'Wijzigen'),
  naar: (bronId) => `/loonheffingskorting/${encodeURIComponent(bronId)}`,
};

type Gegevens = { loonheffingskorting: Promise<Loonheffingskorting> | Loonheffingskorting };

export function loonheffingskortingLoader(): Gegevens {
  return { loonheffingskorting: uitgesteld(listLoonheffingskorting()) };
}

export function LoonheffingskortingPage() {
  const { loonheffingskorting } = useLoaderData<Gegevens>();
  const volgende = useVolgendeStap(loonheffingskorting, volgendeVan);
  return (
    <>
      <PageTitle titel={TITEL} stap={{ ...stapVan('/loonheffingskorting'), volgende }} />
      <LuxParagraph appearance="lead">{VRAAG}</LuxParagraph>
      <KaartMetGegevens gegevens={loonheffingskorting}>
        {(data) => (
          <>
            {data.rijen.map((rij) => (
              <LhkRegel key={rij.bronId} rij={rij} tekst={REGEL} />
            ))}
            <LhkSignaal signaal={data.signaal} />
            <div className={styles.afronden}>
              <LuxParagraph>{NIETS_VERANDEREN}</LuxParagraph>
              <div>
                <KnopLink naar={volgendeVan()}>{VERDER}</KnopLink>
              </div>
            </div>
          </>
        )}
      </KaartMetGegevens>
    </>
  );
}
