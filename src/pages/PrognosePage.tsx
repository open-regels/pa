// Screen 5, Uw belastingprognose (`/prognose`; spec, "5. Uw belastingprognose", after wireframe 05
// and the status slide). Data: GET /prognoses/2026; rules F05–F10 and F12, the signal of F11. The
// API asks the rule engine for it, so without Operaton the card shows the API's 503 (`De
// berekening is nu niet beschikbaar`, spec "Shared states") under the H1. The step and the H1 show
// at once; the cards follow the data (KaartMetGegevens).
//
// What is the API's: the status and its label's code, the reasons and missing items, the kind of
// balance (`saldo.soort`) and its amount (`saldo.bedrag`, never negative), every breakdown row
// with its label and its signed amount (a deduction is negative; the balance row keeps the
// decision's sign), the F11 text and its addition, and the actions. What is the page's: the
// heading for each kind of balance (one exhaustive map over the contract's enum), the text for
// each status, the box and table headings, and the buttons. The page adds, rounds and signs
// nothing.
//
// Under NIET_BEREKENBAAR the API sends no forecast: the page shows no amount and no breakdown,
// the API's missing items (as screen 4) and every action it sends with its title (owner's decision
// of 11 December 2026, Task 29).
//
// Every status follows the same route, 5 → 6 → 7 → 8 (owner's decision of 11 December 2026, one
// route): `Bekijk berekening` (`/uitleg`, step 6) and `Vergelijk wat u kunt doen` (`/scenarios`,
// step 7) in every status. `Volgende stap` follows the forward button that leads to the next step
// in STAPPEN order, from the same value (owner's decision of 11 December 2026, next-step link):
// `Bekijk berekening`.
import { useLoaderData } from 'react-router';

import { getPrognose } from '../api/operaties';
import type { Prognose, Saldo, Status } from '../api/schemas';
import { ContentCard } from '../components/ContentCard';
import { KnopLink } from '../components/KnopLink';
import { PageTitle } from '../components/PageTitle';
import { StatusLabel } from '../components/StatusLabel';
import { OntbrekendeGegevens } from '../features/inkomen/OntbrekendeGegevens';
import { LhkSignaal } from '../features/loonheffingskorting/LhkSignaal';
import { OpbouwTabel, type OpbouwTabelTeksten } from '../features/prognose/OpbouwTabel';
import { SaldoKaart } from '../features/prognose/SaldoKaart';
import { WaaromSchatting } from '../features/prognose/WaaromSchatting';
import { WatKuntUDoen } from '../features/prognose/WatKuntUDoen';
import { RegelversieMelding } from '../features/regelversies/RegelversieMelding';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import styles from './PrognosePage.module.scss';
import { stapVan } from './stappen';
import { STATUS_TEKST } from './statusTeksten';
import { useVolgendeStap } from './volgendeStap';

const TITEL = 'Uw belastingprognose';

/** The card's heading for the kind of balance the API gives (spec 5). */
const SALDO_KOP: Record<Saldo['soort'], string> = {
  BIJBETALEN: 'Geschat te betalen bij de jaarafrekening',
  TERUGKRIJGEN: 'Geschat terug te krijgen bij de jaarafrekening',
  NIHIL: 'U hoeft naar verwachting niets bij te betalen',
};

type MetPrognose = Exclude<Status['code'], 'NIET_BEREKENBAAR'>;

/** The text beside the status label, for a status with a forecast (spec 5). */
const STATUS_UITLEG: Record<MetPrognose, string> = {
  BEREKEND: 'Berekend: we hebben genoeg gegevens en gecontroleerde regels.',
  INDICATIEF: 'Indicatief: een schatting met onzekerheid.',
};

const WAAROM = 'Waarom is dit een schatting?';

const OPBOUW: OpbouwTabelTeksten = {
  caption: 'Opbouw van het verwachte saldo',
  // For screen readers only (owner's decision of 11 December 2026, Task 29); in the owner's B1
  // review.
  kolommen: ['Onderdeel', 'Bedrag'],
  // As screens 1b and 4 (owner's decision of 11 December 2026, Task 25); in the owner's B1 review.
  nietBekend: 'Niet bekend',
};

const NIET_BEREKENEN = 'We kunnen uw belasting nu niet berekenen';
const ONTBREEKT = 'Wat ontbreekt er?';
const DOEN = 'Wat kunt u doen?';

const BEKIJK = 'Bekijk berekening';
const UITLEG = '/uitleg';
const VERGELIJK = 'Vergelijk wat u kunt doen';
const SCENARIOS = '/scenarios';

/** Where the forward button to the next step leads, also for `Volgende stap`: in every status. */
const volgendeVan = (): string => UITLEG;

/** The way on, the same in every status (owner, one route). */
function Knoppen() {
  return (
    <div className={styles.knoppen}>
      <KnopLink naar={volgendeVan()}>{BEKIJK}</KnopLink>
      <KnopLink naar={SCENARIOS} soort="secundair">
        {VERGELIJK}
      </KnopLink>
    </div>
  );
}

type Gegevens = { prognose: Promise<Prognose> | Prognose };

export function prognoseLoader(): Gegevens {
  return { prognose: uitgesteld(getPrognose()) };
}

function Uitkomst({ data }: { data: Prognose }) {
  const { status, prognose } = data;
  const code = status.code;
  if (code === 'NIET_BEREKENBAAR') {
    return (
      <>
        <ContentCard
          titel={NIET_BEREKENEN}
          bijTitel={<StatusLabel status={code} tekst={STATUS_TEKST[code]} />}
        >
          <OntbrekendeGegevens titel={ONTBREEKT} ontbrekend={status.ontbrekend} />
        </ContentCard>
        <WatKuntUDoen titel={DOEN} acties={data.acties} />
        <Knoppen />
      </>
    );
  }
  return (
    <>
      {prognose && (
        <>
          <SaldoKaart
            kop={SALDO_KOP[prognose.saldo.soort]}
            bedrag={prognose.saldo.bedrag}
            status={code}
            label={STATUS_TEKST[code]}
            uitleg={STATUS_UITLEG[code]}
          />
          {code === 'INDICATIEF' && (
            <WaaromSchatting titel={WAAROM} redenen={[...status.redenen, ...status.ontbrekend]} />
          )}
          <OpbouwTabel opbouw={prognose.opbouw} tekst={OPBOUW} />
          <LhkSignaal signaal={prognose.signaal} />
        </>
      )}
      <Knoppen />
    </>
  );
}

export function PrognosePage() {
  const { prognose } = useLoaderData<Gegevens>();
  const volgende = useVolgendeStap(prognose, volgendeVan);
  return (
    <>
      <PageTitle titel={TITEL} stap={{ ...stapVan('/prognose'), volgende }} />
      <KaartMetGegevens gegevens={prognose}>
        {(data) => (
          <>
            <RegelversieMelding regelversie={data.spoor.regelversie} />
            <Uitkomst data={data} />
          </>
        )}
      </KaartMetGegevens>
    </>
  );
}
