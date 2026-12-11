// Screen 2, Deze inkomsten hebben we gevonden (`/inkomsten`; spec, "2. Deze inkomsten hebben we
// gevonden", after wireframe 02). Data: GET /inkomsten. The step, the H1 and the subtitle show at
// once; the cards follow the data (KaartMetGegevens). Every amount, label, missing item, the
// total, the card that adds a source (the action `inkomsten-toevoegen`) and whether the list is
// confirmed are the API's; the other copy is the page's.
//
// `Inkomsten bevestigen` submits a form to this route's action, which posts the confirmation
// (POST /inkomsten/bevestiging) and goes on to `/loonheffingskorting`; when that fails, the page
// stays as it was (no new loading, see inkomstenOpnieuwLaden) and shows the API's title and
// burgerActie at the button. Once confirmed, the page says so and `Verder` links on, as does `Volgende stap`.
//
// After 2b added a lijfrente, it navigates here with LIJFRENTE_TOEGEVOEGD as the navigation state
// (React Router's location state: no browser storage, nothing in the URL), and the page shows
// `De lijfrente is toegevoegd.` under the H1. It shows once: the page keeps it for this view and
// clears the state from the history entry (a replace to the same path, without loading the data
// again), so Back and a reload do not show it again (review M3).
import { LuxButton, LuxParagraph } from '@lux-design-system/components-react';
import { useEffect, useState } from 'react';
import {
  Form,
  redirect,
  type ShouldRevalidateFunction,
  useActionData,
  useLoaderData,
  useLocation,
  useNavigate,
} from 'react-router';

import { voorDeBurger } from '../api/client';
import { bevestigInkomsten, listInkomsten } from '../api/operaties';
import type { Inkomsten } from '../api/schemas';
import { ActieKaart } from '../components/ActieKaart';
import { KnopLink } from '../components/KnopLink';
import { Melding } from '../components/Melding';
import { PageTitle } from '../components/PageTitle';
import { AanvullenKaart } from '../features/inkomsten/AanvullenKaart';
import { InkomstenBron, type InkomstenBronTeksten } from '../features/inkomsten/InkomstenBron';
import { formatBedrag } from '../lib/format';
import styles from './InkomstenPage.module.scss';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import { stapVan } from './stappen';
import { STATUS_TEKST } from './statusTeksten';
import { useVolgendeStap } from './volgendeStap';

const TITEL = 'Deze inkomsten hebben we gevonden';
// Owner's decision of 11 December 2026 (Task 26): without the example person's name.
const ONDERTITEL = 'Belastingjaar 2026 · bedragen zijn voorbeelden';
const TOEGEVOEGD = 'De lijfrente is toegevoegd.';
const TOTAAL = 'Totaal bruto jaarinkomen';
const VRAAG = 'Zijn dit al uw inkomsten over 2026?';
const BEVESTIGEN = 'Inkomsten bevestigen';
const BEVESTIGD = 'U hebt bevestigd dat dit al uw inkomsten zijn.';
const VERDER = 'Verder';
const VOLGENDE = '/loonheffingskorting';

/**
 * Where `Verder` leads, also for `Volgende stap`: once the API says the list is confirmed. Before
 * that, moving on is the confirmation (a POST), so there is no link.
 */
const volgendeVan = (data: Inkomsten) => (data.compleetBevestigd ? VOLGENDE : undefined);

/** The action through which the API offers the card that adds a source. */
const TOEVOEGEN = 'inkomsten-toevoegen';

const BRON: InkomstenBronTeksten = {
  label: (status) => STATUS_TEKST[status],
  alOntvangen: (peildatum, bedrag) => `Al ontvangen tot en met ${peildatum}: ${bedrag}`,
  nogVerwacht: (bedrag) => `Nog verwacht: ${bedrag}`,
  bron: (bron, peildatum) => `Bron: ${bron} · peildatum ${peildatum}`,
};

/** The navigation state with which 2b returns here after adding a lijfrente. */
export const LIJFRENTE_TOEGEVOEGD = { lijfrenteToegevoegd: true } as const;

const naToevoegen = (state: unknown) =>
  typeof state === 'object' &&
  state !== null &&
  (state as Record<string, unknown>).lijfrenteToegevoegd === true;

type Gegevens = { inkomsten: Promise<Inkomsten> | Inkomsten };

export function inkomstenLoader(): Gegevens {
  return { inkomsten: uitgesteld(listInkomsten()) };
}

type Fout = { fout: { titel: string; burgerActie: string } };

/** Posts the confirmation; then on to step 3, or back to the page with what went wrong. */
export async function inkomstenAction(
  bevestig: () => Promise<void> = bevestigInkomsten
): Promise<Response | Fout> {
  try {
    await bevestig();
  } catch (fout) {
    return { fout: voorDeBurger(fout) };
  }
  return redirect(VOLGENDE);
}

/**
 * After a failed confirmation the data has not changed: loading it again would replace the
 * cards, and the button that has focus, with `Gegevens laden…`.
 */
export const inkomstenOpnieuwLaden: ShouldRevalidateFunction = ({
  actionResult,
  defaultShouldRevalidate,
}) =>
  typeof actionResult === 'object' && actionResult !== null && 'fout' in actionResult
    ? false
    : defaultShouldRevalidate;

function Bevestigen({ volgende, fout }: { volgende?: string; fout?: Fout['fout'] }) {
  if (volgende !== undefined) {
    return (
      <div className={styles.afronden}>
        <LuxParagraph>{BEVESTIGD}</LuxParagraph>
        <div>
          <KnopLink naar={volgende}>{VERDER}</KnopLink>
        </div>
      </div>
    );
  }
  return (
    <Form method="post" className={styles.afronden}>
      <LuxParagraph>{VRAAG}</LuxParagraph>
      <div>
        <LuxButton type="submit" appearance="primary-action-button">
          {BEVESTIGEN}
        </LuxButton>
      </div>
      {fout && (
        <Melding type="fout">
          <LuxParagraph>
            <strong>{fout.titel}</strong>
          </LuxParagraph>
          <LuxParagraph>{fout.burgerActie}</LuxParagraph>
        </Melding>
      )}
    </Form>
  );
}

export function InkomstenPage() {
  const { inkomsten } = useLoaderData<Gegevens>();
  const resultaat = useActionData<Fout>();
  const { pathname, state } = useLocation() as { pathname: string; state: unknown };
  const navigate = useNavigate();
  const volgende = useVolgendeStap(inkomsten, volgendeVan);
  // Read once, when the page is reached: the alert stays for this view after the state is cleared.
  const [toegevoegd] = useState(() => naToevoegen(state));

  useEffect(() => {
    if (!naToevoegen(state)) return;
    // Same path, no new data: only the history entry loses its state.
    void navigate(pathname, {
      replace: true,
      state: null,
      preventScrollReset: true,
      defaultShouldRevalidate: false,
    });
  }, [state, pathname, navigate]);

  return (
    <>
      <PageTitle titel={TITEL} stap={{ ...stapVan('/inkomsten'), volgende }} />
      <LuxParagraph appearance="lead">{ONDERTITEL}</LuxParagraph>
      {toegevoegd && (
        <Melding type="info">
          <LuxParagraph>{TOEGEVOEGD}</LuxParagraph>
        </Melding>
      )}
      <KaartMetGegevens gegevens={inkomsten}>
        {(data) => (
          <>
            {data.bronnen.map((bron) => (
              <InkomstenBron key={bron.id} bron={bron} tekst={BRON} />
            ))}
            {data.acties.map((actie) =>
              actie.type === TOEVOEGEN ? (
                <AanvullenKaart key={actie.type} actie={actie} label={STATUS_TEKST.AANVULLEN} />
              ) : (
                <ActieKaart
                  key={actie.type}
                  titel={actie.titel}
                  tekst={actie.tekst}
                  linkTekst={actie.linkTekst}
                  href={actie.href}
                />
              )
            )}
            <LuxParagraph className={styles.totaal}>
              <span>{TOTAAL}</span> <span>{formatBedrag(data.totaalBruto)}</span>
            </LuxParagraph>
            <Bevestigen volgende={volgendeVan(data)} fout={resultaat?.fout} />
          </>
        )}
      </KaartMetGegevens>
    </>
  );
}
