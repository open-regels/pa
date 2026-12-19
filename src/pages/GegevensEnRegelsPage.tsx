// Screen 6b, Gebruikte gegevens en regels (`/uitleg/gegevens-en-regels`; spec, "6b. Gebruikte
// gegevens en regels" and "The trace"). Data: GET /prognoses/2026, section `spoor`. The API asks
// the rule engine for it, so without Operaton the card shows the API's 503 (`De berekening is nu
// niet beschikbaar`, spec "Shared states") under the H1. The step, the H1 and the introduction
// show at once; the data list and the three tables follow the data (KaartMetGegevens).
//
// What is the API's: the calculation's id, tax year and status, the decision and the published version of the rules, the
// parameter set and whether it is confirmed, every input with its value, unit, the words for a
// code or an empty value with a meaning, source, peildatum and origin, every rule with what it
// does, its outcome text and its legal basis, and every parameter with its name, value, unit,
// sources (with their addresses) and status; and the names of the
// income sources (`inkomen.perBron`), to tell the inputs per source apart. What is the page's: the
// headings, labels and column headers, the words for each origin, parameter status and yes/no, and
// how a value is written (src/features/uitleg/).
//
// Under NIET_BEREKENBAAR the trace is complete except for the rules that produce amounts (F04 to
// F10), which the API leaves out (contract, Spoor): the page shows the same list and tables, with
// the status NIET BEREKENBAAR, the inputs a source did not deliver as `Niet bekend`, and the
// parameter set, whose amounts are parameters, not outcomes.
//
// Screen 6b is no step of its own but a part of step 6, reached only from screen 6 (coordinator's
// ruling, Task 30): it shows step 6 above the H1 with `Vorige stap` back to screen 6, unlike
// screens 2b and 3b, which have a button back of their own. It has no forward button, so no
// `Volgende stap`.
import { LuxParagraph } from '@lux-design-system/components-react';
import { useLoaderData } from 'react-router';

import { getPrognose } from '../api/operaties';
import type { Prognose } from '../api/schemas';
import { LinkNaar } from '../components/LinkNaar';
import { PageTitle } from '../components/PageTitle';
import { Berekening, type BerekeningTeksten } from '../features/uitleg/Berekening';
import { GegevensTabel, type GegevensTabelTeksten } from '../features/uitleg/GegevensTabel';
import { ParametersTabel, type ParametersTabelTeksten } from '../features/uitleg/ParametersTabel';
import { RegelsTabel, type RegelsTabelTeksten } from '../features/uitleg/RegelsTabel';
import { RegelversieMelding } from '../features/regelversies/RegelversieMelding';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import { stapVan } from './stappen';
import { STATUS_TEKST } from './statusTeksten';

const TITEL = 'Gebruikte gegevens en regels';
const INLEIDING =
  'Hier ziet u precies welke gegevens en regels we hebben gebruikt. Met dezelfde gegevens en regels komt er altijd hetzelfde uit.';

const VERSIES = 'Versies van de rekenregels';
const NAAR_VERSIES = '/uitleg/regelversies';

/** Step 6, back to screen 6. */
const STAP = { ...stapVan('/uitleg'), vorige: '/uitleg' };

const BEREKENING: BerekeningTeksten = {
  titel: 'Berekening',
  kenmerk: 'Kenmerk',
  belastingjaar: 'Belastingjaar',
  status: 'Status',
  statusTekst: (code) => STATUS_TEKST[code],
  rekenregels: 'Rekenregels',
  regelversie: (beslissing, nummer) => `Versie ${nummer} (${beslissing})`,
  parameters: 'Parameters',
  // The spec gives the unconfirmed wording; the confirmed one is not in the spec: in the owner's
  // B1 review.
  parameterset: (id, bevestigd) =>
    bevestigd
      ? `${id} — bevestigd door de Belastingdienst`
      : `${id} — nog niet bevestigd door de Belastingdienst`,
};

const GEGEVENS: GegevensTabelTeksten = {
  caption: 'Gebruikte gegevens',
  kolommen: ['Gegeven', 'Waarde', 'Bron', 'Peildatum', 'Soort'],
  soort: { BRON: 'Brongegeven', BURGER: 'Door u opgegeven' },
  // Not in the spec: in the owner's B1 review.
  metBron: (omschrijving, bron) => `${omschrijving} (${bron})`,
  // As screens 1b, 4 and 5 (owner's decision of 11 December 2026, Task 25); in the owner's B1
  // review.
  nietBekend: 'Niet bekend',
  // Page copy, as screen 1b (Task 25 review).
  ja: 'Ja',
  nee: 'Nee',
};

const REGELS: RegelsTabelTeksten = {
  caption: 'Toegepaste regels',
  kolommen: ['Regel', 'Wat de regel doet', 'Uitkomst', 'Wettelijke grondslag'],
};

const PARAMETERS: ParametersTabelTeksten = {
  caption: 'Gebruikte bedragen en percentages',
  kolommen: ['Parameter', 'Waarde', 'Bron', 'Status'],
  status: { UIT_HET_ONTWERP: 'Uit het ontwerp', TE_BEVESTIGEN: 'Te bevestigen' },
};

type Gegevens = { prognose: Promise<Prognose> | Prognose };

export function gegevensEnRegelsLoader(): Gegevens {
  return { prognose: uitgesteld(getPrognose()) };
}

export function GegevensEnRegelsPage() {
  const { prognose } = useLoaderData<Gegevens>();
  return (
    <>
      <PageTitle titel={TITEL} stap={STAP} />
      <LuxParagraph appearance="lead">{INLEIDING}</LuxParagraph>
      <KaartMetGegevens gegevens={prognose}>
        {({ spoor, inkomen }) => (
          <>
            <RegelversieMelding regelversie={spoor.regelversie} />
            <Berekening spoor={spoor} tekst={BEREKENING} />
            <LuxParagraph>
              <LinkNaar naar={NAAR_VERSIES}>{VERSIES}</LinkNaar>
            </LuxParagraph>
            <GegevensTabel
              invoer={spoor.invoer}
              bronnamen={new Map(inkomen.perBron.map((bron) => [bron.bronId, bron.naam]))}
              tekst={GEGEVENS}
            />
            <RegelsTabel regels={spoor.tussenresultaten} tekst={REGELS} />
            <ParametersTabel waarden={spoor.parameterset.waarden} tekst={PARAMETERS} />
          </>
        )}
      </KaartMetGegevens>
    </>
  );
}
