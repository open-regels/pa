// Screen 6c, Versies van de rekenregels (`/uitleg/regelversies`; design of 19 December 2026). Data:
// GET /regelversies, and with `?vergelijk=` GET /prognoses/2026 twice: with the current version and
// with the one in the address.
//
// What is the API's: the versions in their order, which one is current, the dates, what changed,
// whether a version is a fictional example, and every amount. What is the page's: the headings,
// the labels and the words around the values. The page shows two answers next to each other; it
// calculates no difference, and shows no actions or next step with a version that does not count.
//
// The version's number in the address goes to the API as it is, from a GET form (as screen 7's
// payer): the API refuses a malformed (400) or unknown (404) one. The comparison then shows the
// API's texts without `Probeer opnieuw`, under the cards, so another choice is the way on. The
// heading names a version only when the API listed it. For the current version there is nothing to
// compare: the cards only, without asking for a forecast.
//
// The cards are the frame: the first answer of this visit, so a choice does not load them again.
// After a choice the focus moves to the comparison's heading; the result follows it in a polite
// live region (KaartMetGegevens `inKaart`). On arrival at the page, also with a choice in the
// address, the focus is the H1's, as on every page.
//
// Part of step 6, like screen 6b, with `Vorige stap` back to 6b.
import { LuxParagraph } from '@lux-design-system/components-react';
import { useEffect, useRef } from 'react';
import { useLoaderData, useLocation, useSearchParams } from 'react-router';

import { ApiError } from '../api/client';
import { getPrognose, listRegelversies } from '../api/operaties';
import type { Prognose, Regelversies } from '../api/schemas';
import { ContentCard } from '../components/ContentCard';
import { PageTitle } from '../components/PageTitle';
import { RegelversieMelding } from '../features/regelversies/RegelversieMelding';
import {
  VergelijkTabel,
  type VergelijkTabelTeksten,
} from '../features/regelversies/VergelijkTabel';
import { VersieKaart, type VersieKaartTeksten } from '../features/regelversies/VersieKaart';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import { stapVan } from './stappen';
import { useEersteAntwoord } from './useEersteAntwoord';

const PAD = '/uitleg/regelversies';
const VELD = 'vergelijk';

const TITEL = 'Versies van de rekenregels';
const INLEIDING =
  'We rekenen altijd met de nieuwste regels. Hier ziet u wat uw prognose is met een andere versie.';

/** Step 6, back to screen 6b. */
const STAP = { ...stapVan('/uitleg'), vorige: '/uitleg/gegevens-en-regels' };

const KAART: VersieKaartTeksten = {
  titel: (nummer, huidig) => `Versie ${nummer}${huidig ? ' (huidige versie)' : ''}`,
  fictief: 'Fictief voorbeeld',
  gepubliceerd: (datum) => `Gepubliceerd op ${datum}`,
  vergelijk: 'Vergelijk met de huidige versie',
};

const TABEL: VergelijkTabelTeksten = {
  caption: 'Uw prognose met twee versies',
  onderdeel: 'Onderdeel',
  huidig: (nummer) => `Versie ${nummer} (nu)`,
  gekozen: (nummer) => `Versie ${nummer}`,
  nietBekend: 'Niet bekend',
};

const vergelijkingTitel = (nummer?: string) =>
  nummer === undefined ? 'Vergelijking' : `Vergelijking met versie ${nummer}`;
const GEEN_PROGNOSE =
  'We kunnen nu geen prognose maken. Daarom kunnen we de versies niet vergelijken.';

export type Lees = {
  versies: () => Promise<Regelversies>;
  prognose: (regelversie?: string) => Promise<Prognose>;
};
type Vergelijking = { huidig: Prognose; gekozen: Prognose };
type Gegevens = {
  versies: Promise<Regelversies>;
  /** With a choice in the address; null when that is the current version. */
  vergelijking?: Promise<Vergelijking | null>;
};

const VIA_API: Lees = {
  versies: listRegelversies,
  prognose: (regelversie) => getPrognose({ regelversie }),
};

const isHuidig = ({ versies }: Regelversies, nummer: string) =>
  versies.some((versie) => versie.huidig && versie.nummer === nummer);

export function regelversiesLoader(request: Request, lees: Lees = VIA_API): Gegevens {
  const vergelijk = new URL(request.url).searchParams.get(VELD);
  const versies = uitgesteld(lees.versies());
  if (vergelijk === null) return { versies };
  const vergelijking = versies.then(async (lijst) => {
    if (isHuidig(lijst, vergelijk)) return null;
    const [huidig, gekozen] = await Promise.all([lees.prognose(), lees.prognose(vergelijk)]);
    return { huidig, gekozen };
  });
  return { versies, vergelijking: uitgesteld(vergelijking) };
}

/** The API refused the version in the address; the same request again changes nothing. */
const kanOpnieuw = (fout: unknown) =>
  !(fout instanceof ApiError && (fout.status === 400 || fout.status === 404));

function Uitkomst({ huidig, gekozen }: Vergelijking) {
  if (!huidig.prognose || !gekozen.prognose) return <LuxParagraph>{GEEN_PROGNOSE}</LuxParagraph>;
  return (
    <>
      {/* Also for the current version: nothing shows unless its rules are fictional. */}
      <RegelversieMelding regelversie={huidig.spoor.regelversie} />
      <RegelversieMelding regelversie={gekozen.spoor.regelversie} />
      <VergelijkTabel
        huidig={{
          nummer: huidig.spoor.regelversie.nummer,
          opbouw: huidig.prognose.opbouw,
        }}
        gekozen={{
          nummer: gekozen.spoor.regelversie.nummer,
          opbouw: gekozen.prognose.opbouw,
        }}
        tekst={TABEL}
      />
    </>
  );
}

/**
 * Focus to the comparison's heading after a choice on this page, not on arrival. Going back to the
 * page without a comparison takes that heading away: the H1 then gets the focus, so it is not lost.
 */
function useFocusNaKeuze() {
  const vak = useRef<HTMLDivElement>(null);
  const { key } = useLocation();
  const vorige = useRef(key);
  useEffect(() => {
    if (vorige.current === key) return;
    vorige.current = key;
    const kop = vak.current?.querySelector('h2') ?? document.querySelector('h1');
    if (!kop) return;
    kop.tabIndex = -1;
    kop.focus();
  }, [key]);
  return vak;
}

export function RegelversiesPage() {
  const { versies, vergelijking } = useLoaderData<Gegevens>();
  const kader = useEersteAntwoord(versies);
  const [zoekparameters] = useSearchParams();
  const vergelijk = zoekparameters.get(VELD);
  const vak = useFocusNaKeuze();
  return (
    <>
      <PageTitle titel={TITEL} stap={STAP} />
      <LuxParagraph appearance="lead">{INLEIDING}</LuxParagraph>
      <KaartMetGegevens gegevens={kader}>
        {(lijst) => (
          <>
            {lijst.versies.map((versie) => (
              <VersieKaart
                key={versie.nummer}
                versie={versie}
                pad={PAD}
                veld={VELD}
                tekst={KAART}
              />
            ))}
            {vergelijking && vergelijk !== null && !isHuidig(lijst, vergelijk) && (
              <div ref={vak}>
                <ContentCard
                  titel={vergelijkingTitel(
                    lijst.versies.find(({ nummer }) => nummer === vergelijk)?.nummer
                  )}
                >
                  <KaartMetGegevens gegevens={vergelijking} inKaart kanOpnieuw={kanOpnieuw}>
                    {(data) => data && <Uitkomst {...data} />}
                  </KaartMetGegevens>
                </ContentCard>
              </div>
            )}
          </>
        )}
      </KaartMetGegevens>
    </>
  );
}
