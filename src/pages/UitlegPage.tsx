// Screen 6, Uw belasting uitgelegd (`/uitleg`; spec, "6. Uw belasting uitgelegd", after wireframe
// 06). Data: GET /prognoses/2026, section `uitleg`. The API asks the rule engine for it, so
// without Operaton the card shows the API's 503 (`De berekening is nu niet beschikbaar`, spec
// "Shared states") under the H1. The step and the H1 show at once; the steps follow the data
// (KaartMetGegevens).
//
// What is the API's: the four steps, in order, each with its code and its text, with the
// decision's amounts, or under NIET_BEREKENBAAR the same steps in general words without amounts
// (contract, Prognose). What is the page's: each step's title (wireframe 06, by the step's code)
// and the buttons. The page computes nothing.
//
// Two buttons (owner's decision of 11 December 2026, Task 30): `Gebruikte gegevens en regels`
// into screen 6b, which belongs to step 6 itself, and the way on to the next step, `Vergelijk wat u
// kunt doen` (`/scenarios`, step 7), in every status: every status follows the same route,
// 5 → 6 → 7 → 8 (owner's decision of 11 December 2026, one route). `Volgende stap` leads to the
// same address, from the same value (owner's decision of 11 December 2026, next-step link).
import { useLoaderData } from 'react-router';

import { getPrognose } from '../api/operaties';
import type { Prognose } from '../api/schemas';
import { KnopLink } from '../components/KnopLink';
import { PageTitle } from '../components/PageTitle';
import { UitlegStappen } from '../features/uitleg/UitlegStappen';
import { RegelversieMelding } from '../features/regelversies/RegelversieMelding';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import styles from './UitlegPage.module.scss';
import { stapVan } from './stappen';
import { useVolgendeStap } from './volgendeStap';

const TITEL = 'Uw belasting uitgelegd';

/** The title of each step, by the code the API gives it (spec 6, from wireframe 06). */
const STAP_TITEL: Record<string, string | undefined> = {
  SAMENVOEGEN: 'Inkomsten worden samengevoegd',
  TARIEVEN: 'Tarieven werken over het totaal',
  HEFFINGSKORTINGEN: 'Heffingskortingen kunnen afnemen',
  VOORHEFFINGEN: 'Voorheffingen worden verrekend',
};

const GEGEVENS_EN_REGELS = 'Gebruikte gegevens en regels';
const NAAR_GEGEVENS_EN_REGELS = '/uitleg/gegevens-en-regels';
// As screen 5's button (spec 5 and 6).
const VERGELIJK = 'Vergelijk wat u kunt doen';
const SCENARIOS = '/scenarios';

/** Where the forward button leads, also for `Volgende stap`: in every status. */
const volgendeVan = (): string => SCENARIOS;

type Gegevens = { prognose: Promise<Prognose> | Prognose };

export function uitlegLoader(): Gegevens {
  return { prognose: uitgesteld(getPrognose()) };
}

export function UitlegPage() {
  const { prognose } = useLoaderData<Gegevens>();
  const volgende = useVolgendeStap(prognose, volgendeVan);
  return (
    <>
      <PageTitle titel={TITEL} stap={{ ...stapVan('/uitleg'), volgende }} />
      <KaartMetGegevens gegevens={prognose}>
        {(data) => (
          <>
            <RegelversieMelding regelversie={data.spoor.regelversie} />
            <UitlegStappen
              stappen={data.uitleg.map((stap, index) => ({
                sleutel: `${index}-${stap.code}`,
                titel: STAP_TITEL[stap.code],
                tekst: stap.tekst,
              }))}
            />
            <div className={styles.knoppen}>
              <KnopLink naar={NAAR_GEGEVENS_EN_REGELS}>{GEGEVENS_EN_REGELS}</KnopLink>
              <KnopLink naar={volgendeVan()} soort="secundair">
                {VERGELIJK}
              </KnopLink>
            </div>
          </>
        )}
      </KaartMetGegevens>
    </>
  );
}
