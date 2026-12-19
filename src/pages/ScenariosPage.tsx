// Screen 7, Wat gebeurt er als u uw situatie aanpast? (`/scenarios`; spec, "7. Wat gebeurt er als
// u uw situatie aanpast?", after wireframe 07). Data: GET /prognoses/2026?instantie=<bronId>;
// rules F10 and F11. The API asks the rule engine for it, so without Operaton the card shows the
// API's 503 (`De berekening is nu niet beschikbaar`, spec "Shared states") under the H1. The step,
// the H1 and the simulation sentence show at once; the cards follow the data (KaartMetGegevens).
// Scenarios are simulation only: the page writes nothing anywhere, it only reads.
//
// What is the API's: each scenario's code, title and kind (`REFERENTIE`, `SIMULATIE`), A's text
// (given with the F11 signal), every balance with its kind, B's text for the change per month
// (more, less or none, with its amount), the payers not counted in B with their reason, C's
// provisional assessment, number of instalments and instalment, the annual tax in the warning,
// the choosable payers and the default, the status and the missing items. What is the page's:
// B's and C's descriptions, the label of a balance for each kind (one exhaustive map over the
// contract's enum), the sentences around the API's amounts, the warning's wording, the form's
// question and button. The page adds, compares, rounds and signs nothing.
//
// C without a provisional assessment: the API leaves all of C's amounts out when nothing is due
// (contract, Scenario), and only then the page says one is not needed (spec 7). When only some are
// left out, the others show and a missing one reads `Niet bekend`: missing is never zero, nor
// "nothing due" (rulings of 11 December 2026, Task 31). Under NIET_BEREKENBAAR the API sends no
// amount at all: the three cards keep their descriptions, the missing items follow them, as on
// screen 5 they follow the status card, and there is no form (nothing could be recalculated) and
// no warning (it names the annual tax).
//
// B's payer is the URL's `instantie`, from a GET form (React Router's `Form`, a native form
// without script): the loader passes it to the API as it is. The API checks it (contract: 400 for
// a malformed id, 404 for one that is not a source of this tab); the page checks nothing. When the
// API refuses it, the loader asks once more without it for the page's frame, so the page does not
// fail as a whole: B's card shows the API's refusal, without `Probeer opnieuw` (the same request
// would be refused again), under the form with the API's default checked, so `Bereken opnieuw`
// is the way on. The radio that is checked is the URL's `instantie` when it is one of the
// choices, else the API's `standaard`; going back or forward in the history checks it again.
//
// Choosing again: the H1, the cards and the form stay, and only B's result loads again, with the
// loading state the cards have (a keyed Suspense inside B's card). The frame shows the first answer
// of this visit; A, C and the annual tax are the same for every payer (spec 7: "blijft in alle
// scenario's"). Focus stays on `Bereken opnieuw`, so the citizen can choose again at once; B's
// result is one polite live region (KaartMetGegevens `inKaart`), so a screen reader reads
// `Gegevens laden…` and then the new result or the error, each once (see the Task 31 report for
// why this and not a focus move).
//
// `Naar uw volgende stap` (`/volgende-stap`) is plain navigation, so `Volgende stap` leads there
// too, from the same value (owner's decision of 11 December 2026, next-step link).
import { LuxButton, LuxParagraph } from '@lux-design-system/components-react';
import { useEffect, useRef, useState } from 'react';
import { Form, useLoaderData, useSearchParams } from 'react-router';

import { ApiError } from '../api/client';
import { getPrognose } from '../api/operaties';
import type { Prognose, Saldo, Scenario } from '../api/schemas';
import { Keuzerondjes } from '../components/Keuzerondjes';
import { KnopLink } from '../components/KnopLink';
import { Melding } from '../components/Melding';
import { PageTitle } from '../components/PageTitle';
import { OntbrekendeGegevens } from '../features/inkomen/OntbrekendeGegevens';
import { ScenarioKaart } from '../features/scenarios/ScenarioKaart';
import { formatBedrag, formatGetal } from '../lib/format';
import { RegelversieMelding } from '../features/regelversies/RegelversieMelding';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import styles from './ScenariosPage.module.scss';
import { stapVan } from './stappen';
import { STATUS_TEKST } from './statusTeksten';
import { useVolgendeStap } from './volgendeStap';

const TITEL = 'Wat gebeurt er als u uw situatie aanpast?';
const PAD = '/scenarios';
const SIMULATIE =
  'Dit is een simulatie. Er verandert niets bij uw instanties of bij de Belastingdienst.';

/** The descriptions of B and C (spec 7); A's is the API's text. */
const OMSCHRIJVING_B = 'Simuleer inhouding bij één gekozen instantie.';
const OMSCHRIJVING_C = 'Verken periodieke betaling gedurende het jaar.';

/**
 * How a balance reads, for each kind the API gives (spec 7 writes `Te betalen bij de
 * jaarafrekening`). TERUGKRIJGEN is not in the spec: wording after screen 5's heading, in the
 * owner's B1 review.
 */
const SALDO_LABEL: Record<Saldo['soort'], string> = {
  BIJBETALEN: 'Te betalen bij de jaarafrekening',
  TERUGKRIJGEN: 'Terug te krijgen bij de jaarafrekening',
  NIHIL: 'Te betalen bij de jaarafrekening',
};

const bedrag = (waarde: number) => formatBedrag(waarde, { centen: true });
const saldoTekst = (saldo: Saldo) => `${SALDO_LABEL[saldo.soort]}: ${bedrag(saldo.bedrag)}`;
const aanslagTekst = (aanslag?: number, termijnen?: number, termijnbedrag?: number) =>
  `Voorlopige aanslag: ${aanslag === undefined ? NIET_BEKEND : bedrag(aanslag)}, in ${
    termijnen === undefined ? NIET_BEKEND : formatGetal(termijnen)
  } termijnen van ${
    termijnbedrag === undefined ? NIET_BEKEND : `ongeveer ${bedrag(termijnbedrag)}`
  } (september tot en met december).`;
const saldoCTekst = (saldo: Saldo) =>
  `${SALDO_LABEL[saldo.soort]}: ongeveer ${bedrag(saldo.bedrag)}.`;
const ECHTE_BEDRAG = 'De Belastingdienst bepaalt het echte bedrag en de termijnen.';
// As screens 1b, 4 and 5, for a value the API did not give; in the owner's B1 review.
const NIET_BEKEND = 'Niet bekend';
const NIETS_NODIG =
  'U hoeft waarschijnlijk niets bij te betalen. Een voorlopige aanslag is dan niet nodig.';
const waarschuwing = (jaarheffing: number) =>
  `Wijziging in inhouding is niet hetzelfde als lagere totale jaarbelasting. Uw belasting over 2026 blijft in alle scenario's ${bedrag(jaarheffing)}. Er verandert alleen wanneer u betaalt.`;

const VRAAG = 'Bij welke instantie houdt u de korting?';
const BEREKEN = 'Bereken opnieuw';
/** The query parameter of the contract, and the radio group's name. */
const VELD = 'instantie';
const VELD_ID = 'scenario-instantie';

// As screen 5.
const ONTBREEKT = 'Wat ontbreekt er?';
const NAAR_VOLGENDE = 'Naar uw volgende stap';
const VOLGENDE_STAP = '/volgende-stap';

/** Where the forward button leads, also for `Volgende stap`: always the next step. */
const volgendeVan = (): string => VOLGENDE_STAP;

const kaartTitel = (scenario: Scenario) => `${scenario.code} — ${scenario.titel}`;
const scenarioVan = (data: Prognose, code: Scenario['code']) =>
  data.scenarios.find((scenario) => scenario.code === code);

type Lees = (instantie?: string) => Promise<Prognose>;
type Gegevens = {
  /** The answer for the URL's `instantie`: B's result. */
  prognose: Promise<Prognose> | Prognose;
  /** The answer for the page's frame: the same, or without `instantie` when the API refused it. */
  kader: Promise<Prognose> | Prognose;
};

/**
 * The API refused the `instantie` as it is: the contract's two answers for it, 400 for a malformed
 * id and 404 for one that is not a source of this tab. Sending the same request again changes
 * nothing. Any other failure (503, no connection, a time-out) is not about the `instantie`.
 */
const weigertInstantie = (fout: unknown) =>
  fout instanceof ApiError && (fout.status === 400 || fout.status === 404);

/** `Probeer opnieuw` in B's card, except for the API's refusal of the `instantie`. */
const kanOpnieuw = (fout: unknown) => !weigertInstantie(fout);

const leesPrognose: Lees = (instantie) => getPrognose({ instantie });

/**
 * The forecast for the URL's `instantie`, passed to the API as it is (the API checks it). Only
 * when the API refuses that `instantie` does the frame ask once more without it (the API's
 * default); any other failure reaches the frame unchanged, so a rule engine that is down gets no
 * second call. Without an `instantie` the frame is the same call.
 */
export function scenariosLoader(request: Request, lees: Lees = leesPrognose): Gegevens {
  const instantie = new URL(request.url).searchParams.get(VELD) ?? undefined;
  const prognose = uitgesteld(lees(instantie));
  if (instantie === undefined) return { prognose, kader: prognose };
  const kader = prognose.catch((fout: unknown) => {
    if (weigertInstantie(fout)) return lees();
    throw fout;
  });
  return { prognose, kader: uitgesteld(kader) };
}

/**
 * The first answer of this visit that arrived, for the page's frame: it stays while a new choice
 * loads. Until one has arrived (still loading, or failed and tried again) it is the current one.
 */
function useEersteAntwoord<T>(gegevens: Promise<T> | T): Promise<T> | T {
  const [eerste, setEerste] = useState<{ gegevens: Promise<T> | T }>();
  useEffect(() => {
    if (eerste) return;
    let actief = true;
    Promise.resolve(gegevens).then(
      () => {
        if (actief) setEerste({ gegevens });
      },
      () => {}
    );
    return () => {
      actief = false;
    };
  }, [eerste, gegevens]);
  return eerste ? eerste.gegevens : gegevens;
}

/** B's result from the API's current answer: its text, its balance, the payers not counted. */
function UitkomstB({ data }: { data: Prognose }) {
  const b = scenarioVan(data, 'B');
  if (!b) return null;
  return (
    <div className={styles.uitkomst}>
      {b.tekst && <LuxParagraph>{b.tekst}</LuxParagraph>}
      {b.saldo && <LuxParagraph>{saldoTekst(b.saldo)}</LuxParagraph>}
      <NietMeegerekend scenario={b} />
    </div>
  );
}

function NietMeegerekend({ scenario }: { scenario: Scenario }) {
  return (scenario.nietMeegerekend ?? []).map((reden) => (
    <LuxParagraph key={`${reden.code}-${reden.bronId ?? ''}`}>{reden.tekst}</LuxParagraph>
  ));
}

/** B's form: one radio per choosable payer, the URL's choice or else the API's default checked. */
function InstantieKeuze({ data, gekozen }: { data: Prognose; gekozen?: string }) {
  const formulier = useRef<HTMLFormElement>(null);
  const keuze = (
    data.keuzeInstanties.find((instantie) => instantie.bronId === gekozen) ??
    data.keuzeInstanties.find((instantie) => instantie.standaard)
  )?.bronId;

  // Back or forward in the history changes the URL but keeps the form: check the URL's choice.
  useEffect(() => {
    const veld = formulier.current?.elements.namedItem(VELD);
    if (keuze === undefined || !veld) return;
    if (veld instanceof RadioNodeList) veld.value = keuze;
    else if (veld instanceof HTMLInputElement) veld.checked = veld.value === keuze;
  }, [keuze]);

  return (
    <Form ref={formulier} method="get" action={PAD} className={styles.formulier}>
      <Keuzerondjes
        id={VELD_ID}
        naam={VELD}
        legenda={VRAAG}
        keuzes={data.keuzeInstanties.map((instantie) => ({
          waarde: instantie.bronId,
          label: instantie.naam,
        }))}
        gekozen={keuze}
      />
      <LuxButton type="submit" appearance="secondary-action-button">
        {BEREKEN}
      </LuxButton>
    </Form>
  );
}

type Props = { data: Prognose; actueel: Promise<Prognose> | Prognose; gekozen?: string };

function Scenarios({ data, actueel, gekozen }: Props) {
  const berekenbaar = data.status.code !== 'NIET_BEREKENBAAR';
  const a = scenarioVan(data, 'A');
  const b = scenarioVan(data, 'B');
  const c = scenarioVan(data, 'C');
  const label = (scenario: Scenario) => ({
    titel: kaartTitel(scenario),
    soort: scenario.soort,
    label: STATUS_TEKST[scenario.soort],
  });

  return (
    <>
      {/* From the frame, so a new choice of payer does not show it again. */}
      <RegelversieMelding regelversie={data.spoor.regelversie} />
      {a && (
        <ScenarioKaart {...label(a)} omschrijving={a.tekst}>
          {a.saldo && <LuxParagraph>{saldoTekst(a.saldo)}</LuxParagraph>}
        </ScenarioKaart>
      )}
      {b && (
        <ScenarioKaart {...label(b)} omschrijving={OMSCHRIJVING_B}>
          {berekenbaar ? (
            <>
              <InstantieKeuze data={data} gekozen={gekozen} />
              <KaartMetGegevens gegevens={actueel} inKaart kanOpnieuw={kanOpnieuw}>
                {(nieuw) => <UitkomstB data={nieuw} />}
              </KaartMetGegevens>
            </>
          ) : (
            <NietMeegerekend scenario={b} />
          )}
        </ScenarioKaart>
      )}
      {c && (
        <ScenarioKaart {...label(c)} omschrijving={OMSCHRIJVING_C}>
          {berekenbaar && <UitkomstC scenario={c} />}
        </ScenarioKaart>
      )}
      {!berekenbaar && (
        <OntbrekendeGegevens titel={ONTBREEKT} ontbrekend={data.status.ontbrekend} />
      )}
      {data.prognose && (
        <Melding type="waarschuwing">
          <LuxParagraph>{waarschuwing(data.prognose.jaarheffing)}</LuxParagraph>
        </Melding>
      )}
      <div>
        <KnopLink naar={volgendeVan()}>{NAAR_VOLGENDE}</KnopLink>
      </div>
    </>
  );
}

/**
 * C's provisional assessment; when the API leaves out all of its amounts, that one is not needed.
 * A single missing amount reads `Niet bekend`.
 */
function UitkomstC({ scenario }: { scenario: Scenario }) {
  const { voorlopigeAanslag, termijnen, termijnbedrag, laatsteTermijn, saldo } = scenario;
  const bedragen = [voorlopigeAanslag, termijnen, termijnbedrag, laatsteTermijn];
  if (bedragen.every((waarde) => waarde === undefined)) {
    return <LuxParagraph>{NIETS_NODIG}</LuxParagraph>;
  }
  return (
    <>
      <LuxParagraph>{aanslagTekst(voorlopigeAanslag, termijnen, termijnbedrag)}</LuxParagraph>
      {saldo && <LuxParagraph>{saldoCTekst(saldo)}</LuxParagraph>}
      <LuxParagraph>{ECHTE_BEDRAG}</LuxParagraph>
    </>
  );
}

export function ScenariosPage() {
  const { prognose, kader: kaderNu } = useLoaderData<Gegevens>();
  const kader = useEersteAntwoord(kaderNu);
  const volgende = useVolgendeStap(kader, volgendeVan);
  const [zoekparameters] = useSearchParams();
  const gekozen = zoekparameters.get(VELD) ?? undefined;
  return (
    <>
      <PageTitle titel={TITEL} stap={{ ...stapVan(PAD), volgende }} />
      <LuxParagraph>{SIMULATIE}</LuxParagraph>
      <KaartMetGegevens gegevens={kader}>
        {(data) => <Scenarios data={data} actueel={prognose} gekozen={gekozen} />}
      </KaartMetGegevens>
    </>
  );
}
