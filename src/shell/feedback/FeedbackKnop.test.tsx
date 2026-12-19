// @vitest-environment jsdom
// Ported from LVG's src/frame/feedback/FeedbackKnop.test.tsx (ef4d30d). PA reads the scenario
// with gekozenScenario() when the form is sent, so the button takes no props.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, SCENARIO_SLEUTEL } from '../../api/client';
import { type FeedbackMelding, stuurFeedback } from '../../api/feedback';
import { expectNoAxeViolations } from '../../test/axe';
import FeedbackKnop from './FeedbackKnop';
import { verklein } from './verklein';

vi.mock('../../api/feedback', () => ({
  stuurFeedback: vi.fn(),
  FEEDBACK_UITDAGING_URL: '/api/v1/feedback/uitdaging',
}));

// The real downscaling needs a canvas; it has its own tests.
vi.mock('./verklein', () => ({ verklein: vi.fn() }));

// The real widget solves a proof of work in a worker; here a button stands in for it.
// It counts its mounts, so a reset (a fresh widget) can be seen.
const { widgetGemount } = vi.hoisted(() => ({ widgetGemount: vi.fn() }));
vi.mock('./AltchaWidget', async () => {
  const { useEffect } = await import('react');
  return {
    AltchaWidget: ({
      onOpgelost,
      onVerlopen,
    }: {
      onOpgelost: (payload: string) => void;
      onVerlopen: () => void;
    }) => {
      useEffect(() => {
        widgetGemount();
      }, []);
      return (
        <>
          <button type="button" onClick={() => onOpgelost('payload')}>
            Ik ben geen robot
          </button>
          <button type="button" onClick={onVerlopen}>
            Controle verlopen
          </button>
        </>
      );
    },
  };
});

const stuur = vi.mocked(stuurFeedback);
const verkleinMock = vi.mocked(verklein);

const PAD = '/inkomsten';
const SHA = '570fd98a1c4e2b7d3f8a9016c5d4e2b7a3f81c40';
const BESCHRIJVING = 'De knop Volgende doet niets.';
const CONTROLE_EERST = 'Zet eerst een vinkje bij de controle hierboven.';
const BEDANKT = 'Bedankt. Uw feedback is ontvangen onder nummer 12.';

// jsdom has <dialog> but not its methods. This stands in for the browser: showModal and close
// set the open attribute, close fires "close", and Esc closes the modal, as a browser does.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const modal = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (modal?.dispatchEvent(new Event('cancel', { cancelable: true }))) modal.close();
  });
});

beforeEach(() => {
  verkleinMock.mockImplementation((bestand: File) =>
    bestand.type.startsWith('image/')
      ? Promise.resolve({
          bestandsnaam: bestand.name,
          mediatype: 'image/png',
          inhoud: 'aVZCT1J3MEtHZ28=',
        })
      : Promise.reject(new Error('geen-afbeelding'))
  );
});

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const toon = () => {
  const router = createMemoryRouter([{ path: '*', element: <FeedbackKnop /> }], {
    initialEntries: [PAD],
  });
  render(<RouterProvider router={router} />);
};

const afbeelding = (naam = 'schermafbeelding.png') =>
  new File(['png'], naam, { type: 'image/png' });

async function open() {
  const user = userEvent.setup();
  toon();
  await user.click(screen.getByRole('button', { name: 'Feedback' }));
  const dialoog = screen.getByRole('dialog', { name: 'Feedback geven' });
  return { user, dialoog };
}

const beschrijving = () => screen.getByRole('textbox', { name: 'Wat wilt u ons laten weten?' });
const plak = (bestanden: File[]) =>
  fireEvent.paste(beschrijving(), { clipboardData: { files: bestanden } });

function uitgesteld<T>() {
  let los!: (waarde: T) => void;
  let faal!: (fout: unknown) => void;
  const belofte = new Promise<T>((resolve, reject) => {
    los = resolve;
    faal = reject;
  });
  return { belofte, los, faal };
}

describe('FeedbackKnop', () => {
  it('opens a modal with focus on its heading, and Annuleren and Esc close it', async () => {
    const { user, dialoog } = await open();

    expect(dialoog).toHaveAttribute('open');
    expect(screen.getByRole('heading', { name: 'Feedback geven' })).toHaveFocus();
    expect(
      screen.getByText(
        'Wat viel u op? Beschrijf wat u deed en wat u zag. Schermafbeeldingen kunt u plakken of slepen in het vak hieronder.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText('Wat u hier invult, ziet alleen het PA-team.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Naam' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'E-mailadres' })).toHaveAccessibleDescription(
      'Alleen als u wilt dat wij contact met u opnemen.'
    );
    expect(screen.getByLabelText('Schermafbeeldingen')).toHaveAccessibleDescription(
      'Plak (Ctrl+V), sleep of kies maximaal 5 afbeeldingen.'
    );
    await expectNoAxeViolations(document.body);

    await user.click(within(dialoog).getByRole('button', { name: 'Annuleren' }));
    expect(dialoog).not.toHaveAttribute('open');
    expect(screen.getByRole('button', { name: 'Feedback' })).toHaveFocus();
    await expectNoAxeViolations(document.body);

    await user.click(screen.getByRole('button', { name: 'Feedback' }));
    expect(screen.getByRole('heading', { name: 'Feedback geven' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(dialoog).not.toHaveAttribute('open');
    expect(screen.getByRole('button', { name: 'Feedback' })).toHaveFocus();
  });

  it('asks for a description before sending, tied to the field', async () => {
    const { user } = await open();

    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    await user.click(screen.getByRole('button', { name: 'Versturen' }));

    expect(beschrijving()).toHaveAccessibleDescription('Vul in wat u ons wilt laten weten.');
    expect(beschrijving()).toHaveAttribute('aria-invalid', 'true');
    expect(stuur).not.toHaveBeenCalled();
    await expectNoAxeViolations(document.body);
  });

  it('adds pasted screenshots as thumbnails that can be removed', async () => {
    const { user } = await open();

    plak([afbeelding()]);

    const voorbeeld = await screen.findByRole('img', { name: 'schermafbeelding.png' });
    // A data URL from the base64 content: the CSP allows no blob: images.
    expect(voorbeeld).toHaveAttribute('src', 'data:image/png;base64,aVZCT1J3MEtHZ28=');
    await expectNoAxeViolations(document.body);

    await user.click(screen.getByRole('button', { name: 'Verwijder schermafbeelding.png' }));
    expect(screen.queryByRole('img', { name: 'schermafbeelding.png' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'kies bestanden' })).toHaveFocus();
  });

  it('refuses a sixth screenshot', async () => {
    const { user } = await open();

    await user.upload(
      screen.getByLabelText('Schermafbeeldingen'),
      [1, 2, 3, 4, 5, 6].map((nummer) => afbeelding(`scherm-${nummer}.png`))
    );

    expect(
      await screen.findByText('U kunt maximaal 5 afbeeldingen toevoegen.')
    ).toBeInTheDocument();
    expect(screen.getAllByRole('img')).toHaveLength(5);
    expect(screen.queryByRole('img', { name: 'scherm-6.png' })).not.toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('refuses a file that is not an image', async () => {
    await open();

    plak([new File(['tekst'], 'notities.txt', { type: 'text/plain' })]);

    expect(await screen.findByText('Dit bestand is geen afbeelding.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('accepts a dropped screenshot', async () => {
    await open();

    fireEvent.drop(screen.getByLabelText('Schermafbeeldingen'), {
      dataTransfer: { files: [afbeelding('gesleept.png')] },
    });

    expect(await screen.findByRole('img', { name: 'gesleept.png' })).toBeInTheDocument();
  });

  it('sends the report with its context, and Sluiten resets the form', async () => {
    vi.stubGlobal('__APP_VERSION__', '2026.12.0');
    vi.stubEnv('VITE_BUILD_SHA', SHA);
    vi.stubEnv('VITE_BUILD_RUN', '28');
    vi.stubEnv('VITE_SITE_URL', 'https://acc.pa.open-regels.nl');
    stuur.mockResolvedValue({ nummer: 12 });
    const { user } = await open();

    await user.type(screen.getByRole('textbox', { name: 'Naam' }), '   ');
    await user.type(beschrijving(), BESCHRIJVING);
    plak([afbeelding()]);
    await screen.findByRole('img', { name: 'schermafbeelding.png' });
    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    // The scenario is read when the form is sent, not when it was opened.
    sessionStorage.setItem(SCENARIO_SLEUTEL, 'lhk-een');
    await user.click(screen.getByRole('button', { name: 'Versturen' }));

    expect(await screen.findByText(BEDANKT)).toBeInTheDocument();
    expect(stuur).toHaveBeenCalledTimes(1);
    const melding = stuur.mock.calls[0]?.[0];
    expect(melding).not.toHaveProperty('naam');
    expect(melding).not.toHaveProperty('email');
    expect(melding).toEqual<FeedbackMelding>({
      beschrijving: BESCHRIJVING,
      schermafbeeldingen: [
        {
          bestandsnaam: 'schermafbeelding.png',
          mediatype: 'image/png',
          inhoud: 'aVZCT1J3MEtHZ28=',
        },
      ],
      context: {
        pagina: PAD,
        scenario: 'lhk-een',
        build: `v2026.12.0 · build 570fd98 · #28 · ${SHA}`,
        site: 'acc.pa.open-regels.nl',
        browser: navigator.userAgent,
      },
      altcha: 'payload',
    });
    expect(screen.getByText(BEDANKT)).toHaveFocus();
    await expectNoAxeViolations(document.body);

    await user.click(screen.getByRole('button', { name: 'Sluiten' }));
    expect(screen.getByRole('button', { name: 'Feedback' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Feedback' }));
    expect(screen.queryByText(BEDANKT)).not.toBeInTheDocument();
    expect(beschrijving()).toHaveValue('');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('sends the default scenario when none was chosen', async () => {
    stuur.mockResolvedValue({ nummer: 12 });
    const { user } = await open();

    await user.type(beschrijving(), BESCHRIJVING);
    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    await user.click(screen.getByRole('button', { name: 'Versturen' }));

    await screen.findByText(BEDANKT);
    expect(stuur.mock.calls[0]?.[0].context.scenario).toBe('bram');
  });

  it('sends a name and email address when they are filled in', async () => {
    stuur.mockResolvedValue({ nummer: 12 });
    const { user } = await open();

    await user.type(screen.getByRole('textbox', { name: 'Naam' }), ' Rianne Janssen ');
    await user.type(screen.getByRole('textbox', { name: 'E-mailadres' }), 'r.janssen@example.nl');
    await user.type(beschrijving(), BESCHRIJVING);
    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    await user.click(screen.getByRole('button', { name: 'Versturen' }));

    await screen.findByText(BEDANKT);
    expect(stuur.mock.calls[0]?.[0]).toMatchObject({
      naam: 'Rianne Janssen',
      email: 'r.janssen@example.nl',
    });
    expect(stuur.mock.calls[0]?.[0]).not.toHaveProperty('schermafbeeldingen');
  });

  // Review Focus 2: empty after trimming means left out, never a 400.
  it('trims name and email, and leaves out a name of only spaces', async () => {
    stuur.mockResolvedValue({ nummer: 12 });
    const { user } = await open();

    await user.type(screen.getByRole('textbox', { name: 'Naam' }), '  ');
    await user.type(screen.getByRole('textbox', { name: 'E-mailadres' }), ' a@b.nl ');
    await user.type(beschrijving(), BESCHRIJVING);
    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    await user.click(screen.getByRole('button', { name: 'Versturen' }));

    await screen.findByText(BEDANKT);
    const melding = stuur.mock.calls[0]?.[0];
    expect(melding).not.toHaveProperty('naam');
    expect(melding).toHaveProperty('email', 'a@b.nl');
  });

  // Review Focus 3: the browser stops a longer description before the API has to refuse it.
  it('limits the description, name and email to what the API accepts', async () => {
    await open();

    expect(beschrijving()).toHaveAttribute('maxLength', '5000');
    expect(screen.getByRole('textbox', { name: 'Naam' })).toHaveAttribute('maxLength', '100');
    expect(screen.getByRole('textbox', { name: 'E-mailadres' })).toHaveAttribute(
      'maxLength',
      '200'
    );
  });

  it('shows what went wrong and what to do, and keeps the description', async () => {
    stuur.mockRejectedValue(
      new ApiError({
        status: 503,
        title: 'Feedback is nu niet beschikbaar',
        burgerActie: 'Probeer het later opnieuw.',
      })
    );
    const { user } = await open();

    await user.type(beschrijving(), BESCHRIJVING);
    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    await user.click(screen.getByRole('button', { name: 'Versturen' }));

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent('Feedback is nu niet beschikbaar');
    expect(melding).toHaveTextContent('Probeer het later opnieuw.');
    expect(beschrijving()).toHaveValue(BESCHRIJVING);
    await expectNoAxeViolations(document.body);
  });

  // The API spends a solution before it calls GitLab, so a 503 has used it up as well.
  it('asks for a fresh check after a 503', async () => {
    stuur.mockRejectedValueOnce(
      new ApiError({
        status: 503,
        title: 'Feedback is nu niet beschikbaar',
        burgerActie: 'Probeer het later opnieuw.',
      })
    );
    const { user } = await open();
    await user.type(beschrijving(), BESCHRIJVING);
    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    expect(widgetGemount).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Versturen' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Feedback is nu niet beschikbaar');
    expect(widgetGemount).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Versturen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Versturen' })).toHaveAccessibleDescription(
      CONTROLE_EERST
    );

    stuur.mockResolvedValueOnce({ nummer: 12 });
    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    await user.click(screen.getByRole('button', { name: 'Versturen' }));
    expect(await screen.findByText(BEDANKT)).toBeInTheDocument();
    expect(stuur).toHaveBeenCalledTimes(2);
  });

  it('shows the general texts for an error that is not the API’s, and asks for a fresh check', async () => {
    stuur.mockRejectedValue(new TypeError('technisch'));
    const { user } = await open();

    await user.type(beschrijving(), BESCHRIJVING);
    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    await user.click(screen.getByRole('button', { name: 'Versturen' }));

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent('Er ging iets mis');
    expect(melding).toHaveTextContent('Probeer het later opnieuw.');
    expect(melding).not.toHaveTextContent('technisch');
    expect(widgetGemount).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Versturen' })).toBeDisabled();
  });

  describe('the email address', () => {
    const EMAIL_ONGELDIG = 'Vul een geldig e-mailadres in, of laat dit veld leeg.';
    const emailVeld = () => screen.getByRole('textbox', { name: 'E-mailadres' });

    it('asks for a valid address, tied to the field, and sends nothing', async () => {
      const { user } = await open();

      await user.type(emailVeld(), 'jan@');
      await user.type(beschrijving(), BESCHRIJVING);
      await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
      await user.click(screen.getByRole('button', { name: 'Versturen' }));

      expect(emailVeld()).toHaveAttribute('aria-invalid', 'true');
      expect(emailVeld()).toHaveAccessibleDescription(expect.stringContaining(EMAIL_ONGELDIG));
      expect(emailVeld()).toHaveFocus();
      expect(stuur).not.toHaveBeenCalled();
      await expectNoAxeViolations(document.body);
    });

    it('clears the error and sends once the address is valid', async () => {
      stuur.mockResolvedValue({ nummer: 12 });
      const { user } = await open();
      await user.type(emailVeld(), 'jan@');
      await user.type(beschrijving(), BESCHRIJVING);
      await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
      await user.click(screen.getByRole('button', { name: 'Versturen' }));
      expect(screen.getByText(EMAIL_ONGELDIG)).toBeInTheDocument();

      await user.type(emailVeld(), 'voorbeeld.nl');
      await user.click(screen.getByRole('button', { name: 'Versturen' }));

      expect(await screen.findByText(BEDANKT)).toBeInTheDocument();
      expect(stuur.mock.calls[0]?.[0]).toHaveProperty('email', 'jan@voorbeeld.nl');
    });

    it('shows no error for a valid address', async () => {
      const { user } = await open();

      await user.type(emailVeld(), 'jan@');
      await user.type(beschrijving(), BESCHRIJVING);
      await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
      await user.click(screen.getByRole('button', { name: 'Versturen' }));
      await user.type(emailVeld(), 'voorbeeld.nl');

      expect(screen.queryByText(EMAIL_ONGELDIG)).not.toBeInTheDocument();
      expect(emailVeld()).not.toHaveAttribute('aria-invalid', 'true');
      await expectNoAxeViolations(document.body);
    });
  });

  it('sends once on a double click, with the button disabled while sending', async () => {
    const antwoord = uitgesteld<{ nummer: number }>();
    stuur.mockReturnValue(antwoord.belofte);
    const { user } = await open();
    await user.type(beschrijving(), BESCHRIJVING);

    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    await user.dblClick(screen.getByRole('button', { name: 'Versturen' }));

    expect(stuur).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Versturen' })).toBeDisabled();
    await expectNoAxeViolations(document.body);
    await act(async () => {
      antwoord.los({ nummer: 12 });
      await antwoord.belofte;
    });
    expect(await screen.findByText(BEDANKT)).toBeInTheDocument();
  });

  describe('progress while sending (owner, 14 December 2026)', () => {
    const VOORTGANG = 'Uw feedback wordt verstuurd. Dit kan enkele seconden duren.';

    async function verstuurUitgesteld() {
      const antwoord = uitgesteld<{ nummer: number }>();
      stuur.mockReturnValue(antwoord.belofte);
      const { user } = await open();
      await user.type(beschrijving(), BESCHRIJVING);
      await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
      await user.click(screen.getByRole('button', { name: 'Versturen' }));
      return antwoord;
    }

    it('says in a status that the report is being sent, with a spinner in the button', async () => {
      const antwoord = await verstuurUitgesteld();

      expect(screen.getByRole('status')).toHaveTextContent(VOORTGANG);
      const knop = screen.getByRole('button', { name: 'Versturen' });
      expect(knop).toHaveTextContent('Versturen…');
      expect(knop.querySelector('[data-voortgang]')).toHaveAttribute('aria-hidden', 'true');
      await expectNoAxeViolations(document.body);

      await act(async () => {
        antwoord.los({ nummer: 12 });
        await antwoord.belofte;
      });
      expect(await screen.findByText(BEDANKT)).toBeInTheDocument();
      expect(screen.queryByText(VOORTGANG)).not.toBeInTheDocument();
    });

    it('takes the progress away when sending fails', async () => {
      const antwoord = await verstuurUitgesteld();
      expect(screen.getByText(VOORTGANG)).toBeInTheDocument();

      await act(async () => {
        antwoord.faal(
          new ApiError({
            status: 503,
            title: 'Feedback is nu niet beschikbaar',
            burgerActie: 'Probeer het later opnieuw.',
          })
        );
        await antwoord.belofte.catch(() => undefined);
      });

      expect(await screen.findByRole('alert')).toHaveTextContent('Probeer het later opnieuw.');
      expect(screen.queryByText(VOORTGANG)).not.toBeInTheDocument();
      const knop = screen.getByRole('button', { name: 'Versturen' });
      expect(knop).toHaveTextContent(/^Versturen$/);
      expect(knop.querySelector('[data-voortgang]')).toBeNull();
    });
  });

  it('does not show a late answer in a form that was closed', async () => {
    const antwoord = uitgesteld<{ nummer: number }>();
    stuur.mockReturnValue(antwoord.belofte);
    const { user } = await open();
    await user.type(beschrijving(), BESCHRIJVING);
    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    await user.click(screen.getByRole('button', { name: 'Versturen' }));

    await user.click(screen.getByRole('button', { name: 'Annuleren' }));
    await act(async () => {
      antwoord.los({ nummer: 12 });
      await antwoord.belofte;
    });
    await user.click(screen.getByRole('button', { name: 'Feedback' }));

    expect(screen.queryByText(BEDANKT)).not.toBeInTheDocument();
    expect(beschrijving()).toHaveValue('');
    // A fresh form: waiting for the check, not for the old send.
    expect(screen.getByRole('button', { name: 'Versturen' })).toHaveAccessibleDescription(
      CONTROLE_EERST
    );
  });

  it('writes nothing to browser storage', async () => {
    const geschreven = vi.spyOn(Storage.prototype, 'setItem');
    stuur.mockResolvedValue({ nummer: 12 });
    const { user } = await open();

    await user.type(screen.getByRole('textbox', { name: 'Naam' }), 'Rianne Janssen');
    await user.type(beschrijving(), BESCHRIJVING);
    plak([afbeelding()]);
    await screen.findByRole('img', { name: 'schermafbeelding.png' });
    await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
    await user.click(screen.getByRole('button', { name: 'Versturen' }));
    await screen.findByText(BEDANKT);

    expect(geschreven).not.toHaveBeenCalled();
  });

  describe('fix round 1 (LVG owner, 5 December 2026)', () => {
    const versturen = () => screen.getByRole('button', { name: 'Versturen' });

    it('keeps Versturen disabled, with a hint, until the check is solved', async () => {
      const { user } = await open();
      await user.type(beschrijving(), BESCHRIJVING);

      expect(versturen()).toBeDisabled();
      expect(versturen()).toHaveAccessibleDescription(CONTROLE_EERST);
      await user.click(versturen());
      // Enter in a field submits the form too; that must not send either.
      const formulier = versturen().closest('form');
      expect(formulier).not.toBeNull();
      if (formulier) fireEvent.submit(formulier);
      expect(stuur).not.toHaveBeenCalled();
      await expectNoAxeViolations(document.body);

      await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
      expect(versturen()).toBeEnabled();
      expect(versturen()).not.toHaveAccessibleDescription(CONTROLE_EERST);
      expect(screen.queryByText(CONTROLE_EERST)).not.toBeInTheDocument();
      await expectNoAxeViolations(document.body);

      await user.click(screen.getByRole('button', { name: 'Controle verlopen' }));
      expect(versturen()).toBeDisabled();
      expect(versturen()).toHaveAccessibleDescription(CONTROLE_EERST);
      expect(stuur).not.toHaveBeenCalled();
    });

    it('takes a screenshot pasted while focus is still on the heading', async () => {
      await open();
      const kop = screen.getByRole('heading', { name: 'Feedback geven' });
      expect(kop).toHaveFocus();

      fireEvent.paste(kop, { clipboardData: { files: [afbeelding('image.png')] } });

      expect(await screen.findByRole('img', { name: 'image.png' })).toBeInTheDocument();
    });

    it('gives repeated names their own name', async () => {
      await open();

      plak([afbeelding('image.png')]);
      await screen.findByRole('img', { name: 'image.png' });
      plak([afbeelding('image.png'), afbeelding('image.png')]);

      expect(
        await screen.findByRole('img', { name: 'schermafbeelding-2.png' })
      ).toBeInTheDocument();
      const namen = screen
        .getAllByRole('button', { name: /^Verwijder / })
        .map((knop) => knop.getAttribute('aria-label'));
      expect(namen).toEqual([
        'Verwijder image.png',
        'Verwijder schermafbeelding-1.png',
        'Verwijder schermafbeelding-2.png',
      ]);
    });

    it('asks for a fresh check after a 429', async () => {
      stuur.mockRejectedValueOnce(
        new ApiError({
          status: 429,
          title: 'Controle niet gelukt',
          burgerActie: 'Probeer het opnieuw.',
        })
      );
      const { user } = await open();
      await user.type(beschrijving(), BESCHRIJVING);
      await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
      expect(widgetGemount).toHaveBeenCalledTimes(1);

      await user.click(versturen());

      expect(await screen.findByRole('alert')).toHaveTextContent('Controle niet gelukt');
      expect(widgetGemount).toHaveBeenCalledTimes(2);
      expect(versturen()).toBeDisabled();
      expect(versturen()).toHaveAccessibleDescription(CONTROLE_EERST);
      expect(beschrijving()).toHaveValue(BESCHRIJVING);
      await expectNoAxeViolations(document.body);

      stuur.mockResolvedValueOnce({ nummer: 12 });
      await user.click(screen.getByRole('button', { name: 'Ik ben geen robot' }));
      await user.click(versturen());
      expect(await screen.findByText(BEDANKT)).toBeInTheDocument();
      expect(stuur).toHaveBeenCalledTimes(2);
    });
  });

  describe('the layout, as in RBA (LVG owner, 5 December 2026)', () => {
    it('groups the form in three numbered sections', async () => {
      const { dialoog } = await open();

      expect(within(dialoog).getAllByRole('group')).toHaveLength(3);
      expect(within(dialoog).getByRole('group', { name: 'Over u' })).toContainElement(
        screen.getByRole('textbox', { name: 'Naam' })
      );
      expect(within(dialoog).getByRole('group', { name: 'Uw feedback' })).toContainElement(
        beschrijving()
      );
      expect(
        within(dialoog).getByRole('group', { name: 'Schermafbeeldingen (niet verplicht)' })
      ).toContainElement(screen.getByLabelText('Schermafbeeldingen'));
      await expectNoAxeViolations(document.body);
    });

    it('marks the description as required and explains the asterisk', async () => {
      await open();

      expect(beschrijving()).toBeRequired();
      expect(beschrijving()).toHaveAttribute(
        'placeholder',
        'Beschrijf zo precies mogelijk wat u deed en wat u zag.'
      );
      expect(screen.getByText('* Dit veld is verplicht.')).toBeInTheDocument();
    });

    it('keeps the native file input out of the tab order', async () => {
      await open();

      expect(screen.getByLabelText('Schermafbeeldingen')).toHaveAttribute('tabIndex', '-1');
    });

    it('opens the file picker from the drop zone', async () => {
      const { user } = await open();
      const kiezen = vi.spyOn(HTMLInputElement.prototype, 'click');

      await user.click(screen.getByRole('button', { name: 'kies bestanden' }));

      expect(kiezen).toHaveBeenCalledTimes(1);
      expect(kiezen.mock.contexts[0]).toBe(screen.getByLabelText('Schermafbeeldingen'));
    });

    it('highlights the drop zone while a file is dragged over it', async () => {
      await open();
      const vlak = screen
        .getByRole('button', { name: 'kies bestanden' })
        .closest<HTMLElement>('[data-sleepvlak]')!;
      expect(vlak).not.toHaveAttribute('data-slepen');

      fireEvent.dragEnter(vlak, { dataTransfer: { files: [] } });
      expect(vlak).toHaveAttribute('data-slepen', 'ja');
      await expectNoAxeViolations(document.body);

      fireEvent.dragLeave(vlak, { dataTransfer: { files: [] } });
      expect(vlak).not.toHaveAttribute('data-slepen');

      fireEvent.dragEnter(vlak, { dataTransfer: { files: [] } });
      fireEvent.drop(vlak, { dataTransfer: { files: [afbeelding('gesleept.png')] } });
      expect(vlak).not.toHaveAttribute('data-slepen');
      expect(await screen.findByRole('img', { name: 'gesleept.png' })).toBeInTheDocument();
    });
  });
});
