// Screen 2b, Inkomsten toevoegen (`/inkomsten/toevoegen`; spec, "2b. Inkomsten toevoegen"). Not
// a step of its own: no step indicator. The form submits to this route's action, which posts what
// the citizen typed, exactly as typed, to POST /inkomsten (contract, `NieuweLijfrente`: the API
// reads the amounts and checks every field). The page converts and checks nothing:
// - on 201 it goes back to `/inkomsten`, replacing this page in the history, with
//   LIJFRENTE_TOEGEVOEGD as React Router's navigation state, so screen 2 shows `De lijfrente is
//   toegevoegd.` (no browser storage, nothing in the URL);
// - on a refusal it stays, keeps what was typed, shows the API's message at each field
//   (`fouten`) and an error summary above the form with the API's title and burgerActie and each
//   message linked to its field; the summary takes focus. A failure without `fouten` (no answer,
//   a 500) shows its title and burgerActie in the same place.
import { LuxButton, LuxParagraph } from '@lux-design-system/components-react';
import { useMemo } from 'react';
import { Form, Navigate, useActionData } from 'react-router';

import { ApiError, voorDeBurger } from '../api/client';
import { addInkomsten, type LijfrenteInvoer } from '../api/operaties';
import type { VeldFout } from '../api/schemas';
import { ContentCard } from '../components/ContentCard';
import { FoutSamenvatting } from '../components/FoutSamenvatting';
import { KnopLink } from '../components/KnopLink';
import { PageTitle } from '../components/PageTitle';
import {
  LijfrenteVelden,
  type LijfrenteVeldenTeksten,
} from '../features/inkomsten/LijfrenteVelden';
import { LIJFRENTE_TOEGEVOEGD } from './InkomstenPage';
import styles from './InkomstenToevoegenPage.module.scss';

const TITEL = 'Inkomsten toevoegen';
const INLEIDING =
  'Vul de gegevens in van uw lijfrente. U vindt ze op uw uitkeringsspecificatie of jaaropgaaf. We gebruiken ze alleen in deze berekening en geven ze aan niemand door.';
const TOEVOEGEN = 'Toevoegen';
const ANNULEREN = 'Annuleren';
const TERUG = '/inkomsten';

/** The form's field names: the contract's `NieuweLijfrente`. */
const NAMEN = [
  'naam',
  'brutoJaar',
  'alOntvangen',
  'ingehoudenLh',
  'ingehoudenZvw',
  'lhkStatus',
] as const satisfies readonly (keyof LijfrenteInvoer)[];

const idVan = (veld: string) => `lijfrente-${veld}`;

const TEKST: LijfrenteVeldenTeksten = {
  soort: { label: 'Soort inkomsten', waarde: 'Lijfrente' },
  velden: [
    { naam: 'naam', id: idVan('naam'), label: 'Naam van de uitvoerder' },
    {
      naam: 'brutoJaar',
      id: idVan('brutoJaar'),
      label: 'Bruto bedrag over heel 2026',
      bedrag: true,
    },
    {
      naam: 'alOntvangen',
      id: idVan('alOntvangen'),
      label: 'Al ontvangen tot en met 31 augustus 2026',
      bedrag: true,
    },
    {
      naam: 'ingehoudenLh',
      id: idVan('ingehoudenLh'),
      label: 'Ingehouden loonheffing tot en met 31 augustus 2026',
      bedrag: true,
    },
    {
      naam: 'ingehoudenZvw',
      id: idVan('ingehoudenZvw'),
      label: 'Ingehouden bijdrage Zvw tot en met 31 augustus 2026',
      bedrag: true,
    },
  ],
  keuze: {
    naam: 'lhkStatus',
    id: idVan('lhkStatus'),
    legenda: 'Wordt bij deze uitkering loonheffingskorting toegepast?',
    // The contract's LhkStatus values, with the spec's answers.
    keuzes: [
      { waarde: 'JA', label: 'Ja' },
      { waarde: 'NEE', label: 'Nee' },
      { waarde: 'ONBEKEND', label: 'Weet ik niet' },
    ],
  },
};

type Resultaat =
  { toegevoegd: true } | { fout: { titel: string; burgerActie: string; fouten: VeldFout[] } };

const alsTekst = (waarde: FormDataEntryValue | null) => (typeof waarde === 'string' ? waarde : '');

/** Posts the lijfrente as typed; the API's answer decides what the page shows. */
export async function lijfrenteAction(
  formulier: FormData,
  voegToe: (invoer: LijfrenteInvoer) => Promise<unknown> = addInkomsten
): Promise<Resultaat> {
  const invoer = Object.fromEntries(
    NAMEN.map((naam) => [naam, alsTekst(formulier.get(naam))])
  ) as LijfrenteInvoer;
  try {
    await voegToe(invoer);
    return { toegevoegd: true };
  } catch (fout) {
    const { titel, burgerActie } = voorDeBurger(fout);
    const fouten = fout instanceof ApiError ? (fout.fouten ?? []) : [];
    return { fout: { titel, burgerActie, fouten } };
  }
}

const opDitFormulier = (veld: string) => (NAMEN as readonly string[]).includes(veld);

export function InkomstenToevoegenPage() {
  const resultaat = useActionData<Resultaat>();
  const fout = resultaat && 'fout' in resultaat ? resultaat.fout : undefined;
  // One list per action result: a new list tells the summary that a new submit was refused, so it
  // takes focus then, and not on every render in between (review M1).
  const samengevat = useMemo(
    () =>
      (fout?.fouten ?? []).map(({ veld, melding }) => ({
        melding,
        veldId: opDitFormulier(veld) ? idVan(veld) : undefined,
      })),
    [fout]
  );

  if (resultaat && 'toegevoegd' in resultaat) {
    return <Navigate to={TERUG} replace state={LIJFRENTE_TOEGEVOEGD} />;
  }

  const fouten = fout?.fouten ?? [];
  const foutmelding = (veld: string) => {
    const meldingen = fouten.filter((f) => f.veld === veld).map((f) => f.melding);
    return meldingen.length > 0 ? meldingen.join(' ') : undefined;
  };

  return (
    <>
      <PageTitle titel={TITEL} />
      <LuxParagraph appearance="lead">{INLEIDING}</LuxParagraph>
      {fout && (
        <FoutSamenvatting titel={fout.titel} burgerActie={fout.burgerActie} fouten={samengevat} />
      )}
      <ContentCard>
        <Form method="post" noValidate className={styles.formulier}>
          <LijfrenteVelden tekst={TEKST} foutmelding={foutmelding} />
          <div className={styles.knoppen}>
            <LuxButton type="submit" appearance="primary-action-button">
              {TOEVOEGEN}
            </LuxButton>
            <KnopLink naar={TERUG} soort="secundair">
              {ANNULEREN}
            </KnopLink>
          </div>
        </Form>
      </ContentCard>
    </>
  );
}
