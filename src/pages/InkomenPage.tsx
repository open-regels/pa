// Screen 4, Uw verwachte inkomen (`/inkomen`; spec, "4. Uw verwachte inkomen", after wireframe
// 04). Data: GET /prognoses/2026, section `inkomen`; rule F04. The API asks the rule engine for
// it, so without Operaton the card shows the API's 503 (`De berekening is nu niet beschikbaar`,
// spec "Shared states") under the H1. The step and the H1 show at once; the cards follow the data
// (KaartMetGegevens).
//
// Every amount is the API's: the total, received and still expected (also each meter's `value`
// and `max`), the amounts per source and the verzamelinkomen; so are the status and the missing
// items. The page adds nothing up. Under NIET_BEREKENBAAR the API leaves out the totals and the
// verzamelinkomen (contract, Inkomen): the page then shows no total, no meters, no total row and
// no verzamelinkomen, and a warning with the API's missing items (`status.ontbrekend`, as screen
// 5). The other copy is the page's.
//
// `Naar uw belastingprognose` is plain navigation, shown with the data, so `Volgende stap` leads
// to the same address from the same value (owner's decision of 11 December 2026). The spec names
// no other way on under NIET_BEREKENBAAR, and screen 5 has its own state for it, so the button
// stays there too.
import { LuxParagraph } from '@lux-design-system/components-react';
import { useLoaderData } from 'react-router';

import { getPrognose } from '../api/operaties';
import type { Prognose } from '../api/schemas';
import { KnopLink } from '../components/KnopLink';
import { Melding } from '../components/Melding';
import { PageTitle } from '../components/PageTitle';
import { InkomenTabel, type InkomenTabelTeksten } from '../features/inkomen/InkomenTabel';
import { OntbrekendeGegevens } from '../features/inkomen/OntbrekendeGegevens';
import { Verzamelinkomen, type VerzamelinkomenTeksten } from '../features/inkomen/Verzamelinkomen';
import { VerwachtInkomen, type VerwachtInkomenTeksten } from '../features/inkomen/VerwachtInkomen';
import { RegelversieMelding } from '../features/regelversies/RegelversieMelding';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import { stapVan } from './stappen';
import { useVolgendeStap } from './volgendeStap';

const TITEL = 'Uw verwachte inkomen';
// As screen 5's heading for the missing items (spec 5, NIET_BEREKENBAAR).
const ONTBREEKT = 'Wat ontbreekt er?';
const INFO =
  'Deze prognose hangt af van de peildatum, hoe actueel de bronnen zijn en wat er nog verandert in 2026.';
const VERDER = 'Naar uw belastingprognose';
const VOLGENDE = '/prognose';

/** Where the button leads, also for `Volgende stap`: shown with the data, as the button is. */
const volgendeVan = () => VOLGENDE;

const VERWACHT: VerwachtInkomenTeksten = {
  totaal: 'Verwacht bruto inkomen heel 2026',
  alOntvangen: (peildatum) => `Al ontvangen (tot en met ${peildatum})`,
  nogVerwacht: 'Nog verwacht',
};

const TABEL: InkomenTabelTeksten = {
  caption: 'Inkomen per bron',
  kolommen: ['Bron', 'Al ontvangen', 'Nog verwacht', 'Heel 2026'],
  // Not in the spec, which names only "a total row": in the owner's B1 review.
  totaal: 'Totaal',
  // As screen 1b (owner's decision of 11 December 2026, Task 25); in the owner's B1 review.
  nietBekend: 'Niet bekend',
};

const VERZAMELINKOMEN: VerzamelinkomenTeksten = {
  zin: (bedrag) =>
    `Uw verzamelinkomen over 2026 is naar verwachting ${bedrag}. Daarover berekenen we de heffingskortingen.`,
  // The info button's name; not in the spec: in the owner's B1 review.
  knop: 'Wat is het verzamelinkomen?',
  uitleg:
    'Uw verzamelinkomen is niet altijd gelijk aan uw bruto inkomen. Aftrekposten en inkomen uit sparen en beleggen tellen ook mee.',
};

type Gegevens = { prognose: Promise<Prognose> | Prognose };

export function inkomenLoader(): Gegevens {
  return { prognose: uitgesteld(getPrognose()) };
}

export function InkomenPage() {
  const { prognose } = useLoaderData<Gegevens>();
  const volgende = useVolgendeStap(prognose, volgendeVan);
  return (
    <>
      <PageTitle titel={TITEL} stap={{ ...stapVan('/inkomen'), volgende }} />
      <KaartMetGegevens gegevens={prognose}>
        {(data) => (
          <>
            <RegelversieMelding regelversie={data.spoor.regelversie} />
            {data.status.code === 'NIET_BEREKENBAAR' && (
              <OntbrekendeGegevens titel={ONTBREEKT} ontbrekend={data.status.ontbrekend} />
            )}
            <VerwachtInkomen inkomen={data.inkomen} tekst={VERWACHT} />
            <InkomenTabel inkomen={data.inkomen} tekst={TABEL} />
            <Verzamelinkomen
              verzamelinkomen={data.inkomen.verzamelinkomen}
              tekst={VERZAMELINKOMEN}
            />
            <Melding type="info">
              <LuxParagraph>{INFO}</LuxParagraph>
            </Melding>
            <div>
              <KnopLink naar={volgendeVan()}>{VERDER}</KnopLink>
            </div>
          </>
        )}
      </KaartMetGegevens>
    </>
  );
}
