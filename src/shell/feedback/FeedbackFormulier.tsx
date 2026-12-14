// The form inside the feedback modal (acc only). The browser checks the required
// description, the format of an email address and the screenshot limits; the API checks
// everything again. The context (page,
// scenario, build, site, browser) is collected when the form is sent, never while rendering,
// and nothing is written to browser storage. `Versturen` stays disabled until the ALTCHA check
// is solved (LVG's owner, 5 December 2026), so an unsolved form never uses up the rate limit.
// Ported from LVG's src/frame/feedback/FeedbackFormulier.tsx. PA reads the scenario with
// gekozenScenario() when the form is sent, and the thumbnail is a data URL made from the
// screenshot's base64 content (the CSP allows no blob: images).
import {
  LuxButton,
  LuxFormField,
  LuxFormFieldDescription,
  LuxFormFieldErrorMessage,
  LuxFormFieldLabel,
  LuxFormFieldTextarea,
  LuxFormFieldTextbox,
  LuxParagraph,
} from '@lux-design-system/components-react';
import {
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router';

import { gekozenScenario, voorDeBurger } from '../../api/client';
import {
  FEEDBACK_UITDAGING_URL,
  type FeedbackMelding,
  type FeedbackSchermafbeelding,
  stuurFeedback,
} from '../../api/feedback';
import { getBuildInfo } from '../../lib/buildInfo';
import { getSiteHost, getSiteUrl } from '../../lib/siteInfo';
import { AltchaWidget } from './AltchaWidget';
import styles from './Feedback.module.scss';
import { verklein } from './verklein';

const MAX_AFBEELDINGEN = 5;
// The contract allows at most 300 characters per context field.
const MAX_CONTEXT = 300;

const TE_VEEL = `U kunt maximaal ${MAX_AFBEELDINGEN} afbeeldingen toevoegen.`;
const GEEN_AFBEELDING = 'Dit bestand is geen afbeelding.';
const VERPLICHT = 'Vul in wat u ons wilt laten weten.';
const EERST_CONTROLE = 'Zet eerst een vinkje bij de controle hierboven.';
// Approved by the owner (B1), 14 December 2026.
const EMAIL_ONGELDIG = 'Vul een geldig e-mailadres in, of laat dit veld leeg.';
// Shown while the report is on its way, which takes one to several seconds (owner,
// 14 December 2026). Approved by the owner (B1), 14 December 2026.
const VOORTGANG = 'Uw feedback wordt verstuurd. Dit kan enkele seconden duren.';

// The API's check (EMAIL in api/src/resources/feedback.js, the contract's `format: email`),
// copied so a malformed address gets an error on its field instead of a 400 tied to none.
// Input checking only, as the required description is.
const EMAIL =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

/** Empty (left out) or a well-formed address. */
const emailGoed = (waarde: string) => {
  const tekst = waarde.trim();
  return !tekst || EMAIL.test(tekst);
};

type Afbeelding = FeedbackSchermafbeelding & { sleutel: number };
type Fout = { titel: string; burgerActie: string };

/** `kop` is the modal's heading, rendered inside the paste area: Ctrl+V works from the start. */
type Props = { onSluiten: () => void; kop: ReactNode };

const EXTENSIE = { 'image/png': 'png', 'image/jpeg': 'jpg' } as const;

// Browsers call every pasted image `image.png`. A name already in the list becomes
// `schermafbeelding-1.png`, `-2`, …, so each thumbnail and remove button has its own name.
function uniekeNaam(afbeelding: FeedbackSchermafbeelding, bezet: Set<string>): string {
  if (!bezet.has(afbeelding.bestandsnaam)) return afbeelding.bestandsnaam;
  let nummer = 1;
  const naam = (n: number) => `schermafbeelding-${n}.${EXTENSIE[afbeelding.mediatype]}`;
  while (bezet.has(naam(nummer))) nummer += 1;
  return naam(nummer);
}

// The label and, when there is one, the full SHA that the build line shows.
function buildTekst(): string {
  const { label, sha } = getBuildInfo();
  return sha ? `${label} · ${sha}` : label;
}

// The thumbnail, from the content itself.
const voorbeeld = ({ mediatype, inhoud }: FeedbackSchermafbeelding) =>
  `data:${mediatype};base64,${inhoud}`;

const zonderLeeg = (waarde: string) => {
  const tekst = waarde.trim();
  return tekst ? tekst : undefined;
};

export function FeedbackFormulier({ onSluiten, kop }: Props) {
  const locatie = useLocation();
  const [naam, setNaam] = useState('');
  const [email, setEmail] = useState('');
  const [beschrijving, setBeschrijving] = useState('');
  const [verplicht, setVerplicht] = useState(false);
  const [emailFout, setEmailFout] = useState(false);
  const [afbeeldingen, setAfbeeldingen] = useState<Afbeelding[]>([]);
  const [bestandsfout, setBestandsfout] = useState<string>();
  const [altcha, setAltcha] = useState<string>();
  // A new key mounts a fresh widget, which must be solved again.
  const [widgetSleutel, setWidgetSleutel] = useState(0);
  const [bezig, setBezig] = useState(false);
  const [slepen, setSlepen] = useState(false);
  const [fout, setFout] = useState<Fout>();
  const [nummer, setNummer] = useState<number>();

  // Refs, not state: two quick clicks or two quick pastes land before React re-renders.
  const verzenden = useRef(false);
  const aantal = useRef(0);
  const volgende = useRef(0);
  const beschrijvingVeld = useRef<HTMLTextAreaElement>(null);
  const emailVeld = useRef<HTMLInputElement>(null);
  const bestandVeld = useRef<HTMLInputElement>(null);
  const kiesKnop = useRef<HTMLButtonElement>(null);
  const bedankt = useRef<HTMLParagraphElement>(null);

  const bestandId = useId();
  const hintId = useId();
  const bestandsfoutId = useId();
  const controleId = useId();
  const emailId = useId();
  const emailHintId = useId();
  const emailFoutId = useId();
  const beschrijvingIds = bestandsfout ? `${hintId} ${bestandsfoutId}` : hintId;

  useEffect(() => {
    if (nummer !== undefined) bedankt.current?.focus();
  }, [nummer]);

  async function voegToe(bestanden: File[]) {
    if (bestanden.length === 0) return;
    const ruimte = MAX_AFBEELDINGEN - aantal.current;
    const welkom = bestanden.slice(0, Math.max(0, ruimte));
    aantal.current += welkom.length;
    let melding = bestanden.length > welkom.length ? TE_VEEL : undefined;

    const nieuw: Afbeelding[] = [];
    for (const bestand of welkom) {
      try {
        nieuw.push({ ...(await verklein(bestand)), sleutel: volgende.current++ });
      } catch {
        aantal.current -= 1;
        melding ??= GEEN_AFBEELDING;
      }
    }
    setBestandsfout(melding);
    if (nieuw.length > 0) {
      setAfbeeldingen((huidig) => {
        const bezet = new Set(huidig.map(({ bestandsnaam }) => bestandsnaam));
        const erbij = nieuw.map((afbeelding) => {
          const bestandsnaam = uniekeNaam(afbeelding, bezet);
          bezet.add(bestandsnaam);
          return { ...afbeelding, bestandsnaam };
        });
        return [...huidig, ...erbij];
      });
    }
  }

  function verwijder(sleutel: number) {
    aantal.current -= 1;
    setAfbeeldingen((huidig) => huidig.filter((afbeelding) => afbeelding.sleutel !== sleutel));
    setBestandsfout(undefined);
    kiesKnop.current?.focus();
  }

  // Pasting text goes to the field as usual; only pasted files are taken.
  function bijPlakken(event: ClipboardEvent<HTMLDivElement>) {
    const bestanden = Array.from(event.clipboardData.files);
    if (bestanden.length === 0) return;
    event.preventDefault();
    void voegToe(bestanden);
  }

  function bijSlepen(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
  }

  // The zone is highlighted while a file is dragged over it. Leaving for one of its own
  // children also fires dragleave; that is not leaving the zone.
  function bijBinnenslepen(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setSlepen(true);
  }

  function bijWegslepen(event: DragEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setSlepen(false);
  }

  // Also stops the browser from setting the dropped files on the file input itself.
  function bijLoslaten(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setSlepen(false);
    void voegToe(Array.from(event.dataTransfer.files));
  }

  async function verstuur(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (verzenden.current || !altcha) return;

    // Each field shows its own error; focus goes to the first field in error.
    const tekst = beschrijving.trim();
    const emailOk = emailGoed(email);
    setEmailFout(!emailOk);
    setVerplicht(!tekst);
    if (!emailOk) {
      emailVeld.current?.focus();
      return;
    }
    if (!tekst) {
      beschrijvingVeld.current?.focus();
      return;
    }

    const melding: FeedbackMelding = {
      beschrijving: tekst,
      context: {
        pagina: locatie.pathname.slice(0, MAX_CONTEXT),
        scenario: gekozenScenario().slice(0, MAX_CONTEXT),
        build: buildTekst().slice(0, MAX_CONTEXT),
        site: getSiteHost(getSiteUrl()).slice(0, MAX_CONTEXT),
        browser: navigator.userAgent.slice(0, MAX_CONTEXT),
      },
    };
    // The API refuses an empty string, so empty fields are left out.
    const naamTekst = zonderLeeg(naam);
    const emailTekst = zonderLeeg(email);
    if (naamTekst) melding.naam = naamTekst;
    if (emailTekst) melding.email = emailTekst;
    if (afbeeldingen.length > 0) {
      melding.schermafbeeldingen = afbeeldingen.map(({ bestandsnaam, mediatype, inhoud }) => ({
        bestandsnaam,
        mediatype,
        inhoud,
      }));
    }
    melding.altcha = altcha;

    verzenden.current = true;
    setBezig(true);
    setFout(undefined);
    try {
      setNummer((await stuurFeedback(melding)).nummer);
    } catch (error) {
      // The API spends a solution before it calls GitLab, and a send that failed on the way
      // may have reached it: after any failure the next attempt needs a fresh widget.
      setAltcha(undefined);
      setWidgetSleutel((sleutel) => sleutel + 1);
      setFout(voorDeBurger(error));
    } finally {
      verzenden.current = false;
      setBezig(false);
    }
  }

  if (nummer !== undefined) {
    return (
      <div className={styles.formulier}>
        {kop}
        <p ref={bedankt} tabIndex={-1} role="status" className={styles.bedankt}>
          Bedankt. Uw feedback is ontvangen onder nummer {nummer}.
        </p>
        <div className={styles.knoppen}>
          <LuxButton type="button" appearance="primary-action-button" onClick={onSluiten}>
            Sluiten
          </LuxButton>
        </div>
      </div>
    );
  }

  return (
    <div onPaste={bijPlakken}>
      {kop}
      <form noValidate className={styles.formulier} onSubmit={(event) => void verstuur(event)}>
        <LuxParagraph>
          Wat viel u op? Beschrijf wat u deed en wat u zag. Schermafbeeldingen kunt u plakken of
          slepen in het vak hieronder.
        </LuxParagraph>

        <Sectie nummer={1} titel="Over u">
          <div className={styles.paar}>
            {/* LUX types onChange on the field's wrapper; the event comes from its input. */}
            <LuxFormFieldTextbox
              label="Naam"
              autoComplete="name"
              maxLength={100}
              value={naam}
              onChange={(event) => setNaam((event.target as HTMLInputElement).value)}
            />
            {/* LUX's parts around a native input, as in components/Tekstveld.tsx:
                LuxFormFieldTextbox drops `aria-invalid` (LuxTextbox does not pass `invalid` on
                to the textbox, which then writes it as undefined). */}
            <LuxFormField
              type="text"
              invalid={emailFout}
              label={<LuxFormFieldLabel htmlFor={emailId}>E-mailadres</LuxFormFieldLabel>}
              description={
                <LuxFormFieldDescription
                  id={emailHintId}
                  appearance={emailFout ? 'invalid' : undefined}
                >
                  Alleen als u wilt dat wij contact met u opnemen.
                </LuxFormFieldDescription>
              }
              errorMessage={
                emailFout ? (
                  <LuxFormFieldErrorMessage id={emailFoutId}>
                    {EMAIL_ONGELDIG}
                  </LuxFormFieldErrorMessage>
                ) : undefined
              }
              input={
                <input
                  ref={emailVeld}
                  id={emailId}
                  type="email"
                  autoComplete="email"
                  maxLength={200}
                  dir="auto"
                  spellCheck={false}
                  className={`utrecht-textbox utrecht-textbox--html-input${emailFout ? ' utrecht-textbox--invalid' : ''}`}
                  aria-invalid={emailFout || undefined}
                  aria-describedby={emailFout ? `${emailHintId} ${emailFoutId}` : emailHintId}
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (emailGoed(event.target.value)) setEmailFout(false);
                  }}
                />
              }
            />
          </div>
        </Sectie>

        <Sectie nummer={2} titel="Uw feedback">
          {/* The asterisk after the label comes from the stylesheet, out of the accessible name. */}
          <LuxFormFieldTextarea
            label="Wat wilt u ons laten weten?"
            className={styles.verplicht}
            required
            rows={5}
            maxLength={5000}
            placeholder="Beschrijf zo precies mogelijk wat u deed en wat u zag."
            inputRef={beschrijvingVeld}
            invalid={verplicht}
            errorMessage={verplicht ? VERPLICHT : undefined}
            value={beschrijving}
            onChange={(event) => {
              setBeschrijving(event.target.value);
              if (event.target.value.trim()) setVerplicht(false);
            }}
          />
        </Sectie>

        <Sectie nummer={3} titel="Schermafbeeldingen (niet verplicht)">
          <LuxParagraph appearance="small" id={hintId}>
            Plak (Ctrl+V), sleep of kies maximaal {MAX_AFBEELDINGEN} afbeeldingen.
          </LuxParagraph>
          <div
            data-sleepvlak
            data-slepen={slepen ? 'ja' : undefined}
            className={styles.sleepvlak}
            onDragEnter={bijBinnenslepen}
            onDragOver={bijSlepen}
            onDragLeave={bijWegslepen}
            onDrop={bijLoslaten}
          >
            {/* The native input stays for its label and for assistive technology; the button
                below is the visible way to it. */}
            <label htmlFor={bestandId} className={styles.verborgen}>
              Schermafbeeldingen
            </label>
            <input
              ref={bestandVeld}
              id={bestandId}
              type="file"
              accept="image/*"
              multiple
              tabIndex={-1}
              aria-describedby={beschrijvingIds}
              className={styles.verborgen}
              onChange={(event) => {
                const bestanden = Array.from(event.target.files ?? []);
                // Empty it, so the same file can be chosen again after removing it.
                event.target.value = '';
                void voegToe(bestanden);
              }}
            />
            <p className={styles.sleeptekst}>
              Plak, sleep of{' '}
              <button
                ref={kiesKnop}
                type="button"
                className={styles.kies}
                aria-describedby={beschrijvingIds}
                onClick={() => bestandVeld.current?.click()}
              >
                kies bestanden
              </button>
            </p>
          </div>
          <div aria-live="polite">
            {bestandsfout && (
              <LuxFormFieldErrorMessage id={bestandsfoutId}>
                {bestandsfout}
              </LuxFormFieldErrorMessage>
            )}
          </div>
          {afbeeldingen.length > 0 && (
            <ul className={styles.voorbeelden}>
              {afbeeldingen.map((afbeelding) => (
                <li key={afbeelding.sleutel} className={styles.voorbeeld}>
                  <img
                    src={voorbeeld(afbeelding)}
                    alt={afbeelding.bestandsnaam}
                    className={styles.miniatuur}
                  />
                  <LuxButton
                    type="button"
                    appearance="secondary-action-button"
                    size="small"
                    aria-label={`Verwijder ${afbeelding.bestandsnaam}`}
                    onClick={() => verwijder(afbeelding.sleutel)}
                  >
                    Verwijder
                  </LuxButton>
                </li>
              ))}
            </ul>
          )}
        </Sectie>

        <AltchaWidget
          key={widgetSleutel}
          uitdagingUrl={FEEDBACK_UITDAGING_URL}
          onOpgelost={setAltcha}
          onVerlopen={() => setAltcha(undefined)}
        />

        {fout && (
          <div role="alert" className={styles.fout}>
            <p className={styles.foutTitel}>{fout.titel}</p>
            <p>{fout.burgerActie}</p>
          </div>
        )}

        <div className={styles.afsluiting}>
          <div className={styles.knoppen}>
            <LuxButton
              type="submit"
              appearance="primary-action-button"
              disabled={bezig || !altcha}
              aria-describedby={altcha ? undefined : controleId}
            >
              {/* While sending: a spinner and an ellipsis, both hidden from assistive technology,
                  so the name stays "Versturen"; the status below says what is happening. */}
              {bezig && <span data-voortgang="" aria-hidden="true" className={styles.draaier} />}
              Versturen
              {bezig && <span aria-hidden="true">…</span>}
            </LuxButton>
            <LuxButton type="button" appearance="secondary-action-button" onClick={onSluiten}>
              Annuleren
            </LuxButton>
            <LuxParagraph appearance="small" className={styles.melding}>
              Wat u hier invult, ziet alleen het PA-team.
            </LuxParagraph>
          </div>
          {/* Always rendered, so screen readers announce the text when it appears. */}
          <div role="status" className={styles.voortgang}>
            {bezig && VOORTGANG}
          </div>
          {!altcha && (
            <LuxParagraph id={controleId} appearance="small">
              {EERST_CONTROLE}
            </LuxParagraph>
          )}
          <LuxParagraph appearance="small">* Dit veld is verplicht.</LuxParagraph>
        </div>
      </form>
    </div>
  );
}

/** A numbered card: a fieldset whose legend carries the number (decorative) and the title. */
function Sectie({
  nummer,
  titel,
  children,
}: {
  nummer: number;
  titel: string;
  children: ReactNode;
}) {
  return (
    <fieldset className={styles.sectie}>
      <legend className={styles.sectieKop}>
        <span aria-hidden="true" className={styles.nummer}>
          {nummer}
        </span>
        {titel}
      </legend>
      <div className={styles.sectieInhoud}>{children}</div>
    </fieldset>
  );
}
