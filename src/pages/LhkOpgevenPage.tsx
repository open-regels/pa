// Screen 3b, Loonheffingskorting opgeven (`/loonheffingskorting/:bronId`; spec, "3b.
// Loonheffingskorting opgeven"). Not a step of its own: no step indicator. The `bronId` in the
// URL is the API's opaque id of the source; nothing else goes in the URL.
//
// The H1 names the payer, so the loader awaits the source's row before the page shows
// (GET /loonheffingskorting/{bronId}, contract 1.2.0; plan, Task 27 deviation of 11 December
// 2026). That call reads only the tab's sandbox and the mock sources, never the rule engine, so
// the wait is short; a generic H1 shown first would be copy the spec lacks, and the H1 would
// change under the citizen's focus. The row gives the payer's name (`uitvoerder`) and the current
// status, which the radio group preselects. When the call fails, the route's error screen shows
// the API's own title as the H1 with its burgerActie (RouteFout): for an id the API does not
// know, `Niet gevonden` and `Ga terug en probeer het opnieuw.`.
//
// `Opslaan` submits to this route's action, which PUTs the chosen status as sent
// (PUT /loonheffingskorting/{bronId}; the API checks it) and goes back to `/loonheffingskorting`,
// where the rows load again. On a refusal (400, or 404 when the source is gone) the page stays,
// keeps the choice, and shows the API's title and burgerActie in the error summary. The contract's
// 400 carries no messages per field, and the radio group always has a choice, so the page maps
// none to the field (Task 27 review, ruling e).
import { LuxButton, LuxParagraph } from '@lux-design-system/components-react';
import {
  Form,
  redirect,
  type ShouldRevalidateFunction,
  useActionData,
  useLoaderData,
} from 'react-router';

import { voorDeBurger } from '../api/client';
import { getLoonheffingskorting, setLoonheffingskorting } from '../api/operaties';
import type { LhkRij } from '../api/schemas';
import { ContentCard } from '../components/ContentCard';
import { FoutSamenvatting, type SamengevatteFout } from '../components/FoutSamenvatting';
import { Keuzerondjes } from '../components/Keuzerondjes';
import { KnopLink } from '../components/KnopLink';
import { PageTitle } from '../components/PageTitle';
import styles from './LhkOpgevenPage.module.scss';

const titel = (naam: string) => `Loonheffingskorting bij ${naam}`;
const vraag = (naam: string) => `Wordt bij ${naam} loonheffingskorting toegepast?`;
const hint = (naam: string) =>
  `U vindt dit op uw uitkeringsspecificatie, of u kunt het vragen aan ${naam}. Wat u hier invult, telt in de berekening als door u opgegeven.`;
const OPSLAAN = 'Opslaan';
const ANNULEREN = 'Annuleren';
const TERUG = '/loonheffingskorting';

/** The form's one field: the contract's `LhkAntwoord`. */
const VELD = 'status';
const VELD_ID = 'lhk-status';

// The contract's LhkStatus values, with the spec's answers.
const KEUZES = [
  { waarde: 'JA', label: 'Ja' },
  { waarde: 'NEE', label: 'Nee' },
  { waarde: 'ONBEKEND', label: 'Weet ik niet' },
];

type Gegevens = { rij: LhkRij };

/** The source's row from the API; a refusal (404 for an unknown id) goes to RouteFout. */
export async function lhkOpgevenLoader(
  bronId: string,
  lees: (bronId: string) => Promise<LhkRij> = getLoonheffingskorting
): Promise<Gegevens> {
  return { rij: await lees(bronId) };
}

// `fouten` is always empty (ruling e), but a new list per refusal: the summary takes focus once
// for each refusal, as on screen 2b.
type Fout = { fout: { titel: string; burgerActie: string; fouten: SamengevatteFout[] } };

/** Puts the chosen status as sent; then back to screen 3, or the API's refusal. */
export async function lhkOpgevenAction(
  bronId: string,
  formulier: FormData,
  zet: (bronId: string, status: string) => Promise<unknown> = setLoonheffingskorting
): Promise<Response | Fout> {
  const waarde = formulier.get(VELD);
  try {
    await zet(bronId, typeof waarde === 'string' ? waarde : '');
  } catch (fout) {
    return { fout: { ...voorDeBurger(fout), fouten: [] } };
  }
  return redirect(TERUG);
}

/** After a refusal nothing has changed: the row is not loaded again, so the choice stays. */
export const lhkOpgevenOpnieuwLaden: ShouldRevalidateFunction = ({
  actionResult,
  defaultShouldRevalidate,
}) =>
  typeof actionResult === 'object' && actionResult !== null && 'fout' in actionResult
    ? false
    : defaultShouldRevalidate;

export function LhkOpgevenPage() {
  const { rij } = useLoaderData<Gegevens>();
  const resultaat = useActionData<Fout>();
  const fout = resultaat?.fout;
  const naam = rij.uitvoerder;

  return (
    <>
      <PageTitle titel={titel(naam)} />
      {fout && (
        <FoutSamenvatting titel={fout.titel} burgerActie={fout.burgerActie} fouten={fout.fouten} />
      )}
      <ContentCard>
        {/* Keyed by source: another source's form never keeps a choice made for this one. */}
        <Form key={rij.bronId} method="post" noValidate className={styles.formulier}>
          <Keuzerondjes
            id={VELD_ID}
            naam={VELD}
            legenda={vraag(naam)}
            keuzes={KEUZES}
            gekozen={rij.status}
          />
          <LuxParagraph>{hint(naam)}</LuxParagraph>
          <div className={styles.knoppen}>
            <LuxButton type="submit" appearance="primary-action-button">
              {OPSLAAN}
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
