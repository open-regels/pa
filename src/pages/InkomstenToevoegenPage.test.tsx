// @vitest-environment jsdom
// Screen 2b, Inkomsten toevoegen (spec, "2b. Inkomsten toevoegen"; contract, addInkomsten). The
// form sends what the citizen typed, as typed; the API reads and checks it and answers 400 with a
// message per field, which the page shows at each field and in a summary above the form.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import type { LijfrenteInvoer } from '../api/operaties';
import { Bron, Probleem } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { renderPagina, verbodenFetch } from '../test/render';
import { LIJFRENTE_TOEGEVOEGD } from './InkomstenPage';
import { InkomstenToevoegenPage, lijfrenteAction } from './InkomstenToevoegenPage';

const H1 = 'Inkomsten toevoegen';
const NAAM = 'Naam van de uitvoerder';
const BRUTO = 'Bruto bedrag over heel 2026';
const ONTVANGEN = 'Al ontvangen tot en met 31 augustus 2026';
const LH = 'Ingehouden loonheffing tot en met 31 augustus 2026';
const ZVW = 'Ingehouden bijdrage Zvw tot en met 31 augustus 2026';
const LHK = 'Wordt bij deze uitkering loonheffingskorting toegepast?';
const BEDRAGEN = [BRUTO, ONTVANGEN, LH, ZVW];

const fouten400 = contractExamples('addInkomsten', 400);
const velden = Probleem.parse(fouten400.velden);
const teVeel = Probleem.parse(fouten400['te-veel-ontvangen']);
const nieuweBron = Bron.parse(contractExample('addInkomsten', 201));

type VoegToe = (invoer: LijfrenteInvoer) => Promise<Bron>;

const toon = (voegToe: VoegToe = () => Promise.resolve(nieuweBron)) =>
  renderPagina({
    patroon: '/inkomsten/toevoegen',
    pad: '/inkomsten/toevoegen',
    action: async ({ request }) => lijfrenteAction(await request.formData(), voegToe),
    element: <InkomstenToevoegenPage />,
  });

const weigert = (probleem: Probleem) =>
  vi.fn<VoegToe>(() => Promise.reject(new ApiError(probleem)));

async function vulIn(user: ReturnType<typeof userEvent.setup>, waarden: Record<string, string>) {
  for (const [label, waarde] of Object.entries(waarden)) {
    await user.type(screen.getByLabelText(label), waarde);
  }
}

const WALKTHROUGH = {
  [NAAM]: 'Verzekeraar Zekerheid',
  [BRUTO]: '5000',
  [ONTVANGEN]: '3350',
  [LH]: '598',
  [ZVW]: '162,48',
};

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InkomstenToevoegenPage', () => {
  it('shows the H1 without a step, the introduction and the labels', async () => {
    toon();

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(screen.queryByText(/^Stap /)).toBeNull();
    expect(
      screen.getByText(
        'Vul de gegevens in van uw lijfrente. U vindt ze op uw uitkeringsspecificatie of jaaropgaaf. We gebruiken ze alleen in deze berekening en geven ze aan niemand door.'
      )
    ).toBeInTheDocument();
    const soort = screen.getByText('Soort inkomsten', { selector: 'dt' });
    expect(soort.nextElementSibling).toHaveTextContent('Lijfrente');

    const naam = screen.getByLabelText(NAAM);
    expect(naam).toHaveAttribute('type', 'text');
    expect(naam).not.toHaveAttribute('inputmode');
    for (const label of BEDRAGEN) {
      const veld = screen.getByLabelText(label);
      expect(veld).toHaveAttribute('type', 'text');
      expect(veld).toHaveAttribute('inputmode', 'decimal');
      expect(veld).not.toHaveAttribute('aria-invalid');
    }
    const groep = screen.getByRole('group', { name: LHK });
    expect(
      within(groep)
        .getAllByRole('radio')
        .map((radio) => radio.getAttribute('value'))
    ).toEqual(['JA', 'NEE', 'ONBEKEND']);
    expect(within(groep).getByLabelText('Ja')).not.toBeChecked();
    expect(within(groep).getByLabelText('Nee')).not.toBeChecked();
    expect(within(groep).getByLabelText('Weet ik niet')).not.toBeChecked();

    expect(screen.getByRole('button', { name: 'Toevoegen' })).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('link', { name: 'Annuleren' })).toHaveAttribute('href', '/inkomsten');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await expectNoAxeViolations(document.body);
  });

  it('sends the values exactly as typed and returns to /inkomsten with the alert', async () => {
    const user = userEvent.setup();
    const voegToe = vi.fn<VoegToe>(() => Promise.resolve(nieuweBron));
    const router = toon(voegToe);
    await screen.findByRole('heading', { level: 1, name: H1 });

    await vulIn(user, WALKTHROUGH);
    await user.click(screen.getByLabelText('Nee'));
    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/inkomsten'));
    expect(router.state.location.state).toEqual(LIJFRENTE_TOEGEVOEGD);
    expect(voegToe).toHaveBeenCalledWith({
      naam: 'Verzekeraar Zekerheid',
      brutoJaar: '5000',
      alOntvangen: '3350',
      ingehoudenLh: '598',
      ingehoudenZvw: '162,48',
      lhkStatus: 'NEE',
    });
  });

  it('sends odd amounts and an empty form as they are: the API reads them', async () => {
    const user = userEvent.setup();
    const voegToe = weigert(velden);
    toon(voegToe);
    await screen.findByRole('heading', { level: 1, name: H1 });

    await user.type(screen.getByLabelText(BRUTO), '€ 5.000,50');
    await user.type(screen.getByLabelText(ZVW), 'abc');
    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));

    await waitFor(() => expect(voegToe).toHaveBeenCalledTimes(1));
    expect(voegToe).toHaveBeenCalledWith({
      naam: '',
      brutoJaar: '€ 5.000,50',
      alOntvangen: '',
      ingehoudenLh: '',
      ingehoudenZvw: 'abc',
      lhkStatus: '',
    });
  });

  it("shows each of the API's messages at its field and in a linked summary that takes focus", async () => {
    const user = userEvent.setup();
    const router = toon(weigert(velden));
    await screen.findByRole('heading', { level: 1, name: H1 });

    await user.type(screen.getByLabelText(ZVW), 'abc');
    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));

    const samenvatting = await screen.findByRole('alert');
    const kader = samenvatting.closest('[tabindex="-1"]');
    await waitFor(() => expect(kader).toHaveFocus());
    expect(samenvatting).toHaveTextContent(velden.title);
    expect(samenvatting).toHaveTextContent(velden.burgerActie);
    const links = within(samenvatting).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Vul het bruto bedrag in.',
      "Vul een bedrag in euro's in, bijvoorbeeld 5000 of 5000,50.",
    ]);

    const bruto = screen.getByLabelText(BRUTO);
    const zvw = screen.getByLabelText(ZVW);
    expect(bruto).toHaveAttribute('aria-invalid', 'true');
    expect(bruto).toHaveAccessibleDescription('Vul het bruto bedrag in.');
    expect(zvw).toHaveAttribute('aria-invalid', 'true');
    expect(zvw).toHaveAccessibleDescription(
      "Vul een bedrag in euro's in, bijvoorbeeld 5000 of 5000,50."
    );
    expect(links[0]).toHaveAttribute('href', `#${bruto.id}`);
    expect(links[1]).toHaveAttribute('href', `#${zvw.id}`);
    for (const label of [NAAM, ONTVANGEN, LH]) {
      expect(screen.getByLabelText(label)).not.toHaveAttribute('aria-invalid');
    }
    // What the citizen typed stays.
    expect(zvw).toHaveValue('abc');
    expect(router.state.location.pathname).toBe('/inkomsten/toevoegen');
    await expectNoAxeViolations(document.body);

    // A link in the summary takes the citizen to its field.
    await user.click(links[1]!);
    expect(zvw).toHaveFocus();
  });

  // Review M1: the summary takes focus when it appears and after each new refusal, never on a
  // re-render of the page in between.
  it('keeps focus where the citizen is when the page renders again without a new submit', async () => {
    const user = userEvent.setup();
    const router = toon(weigert(velden));
    await screen.findByRole('heading', { level: 1, name: H1 });

    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));
    const samenvatting = await screen.findByRole('alert');
    await waitFor(() => expect(samenvatting.closest('[tabindex="-1"]')).toHaveFocus());

    const bruto = screen.getByLabelText(BRUTO);
    await user.click(bruto);
    expect(bruto).toHaveFocus();
    // A change of router state renders the page again, with the same refusal: a fetcher's load
    // changes the router's state without a navigation, so the action's result stays.
    const pagina = router.routes[0]?.children?.[0]?.id;
    if (!pagina) throw new Error('No page route');
    await act(async () => {
      await router.fetch('opnieuw-tekenen', pagina, '/inkomsten/toevoegen');
    });

    expect(screen.getByRole('alert')).toHaveTextContent(velden.title);
    expect(bruto).toHaveFocus();
  });

  it('takes focus again when a new submit is refused again', async () => {
    const user = userEvent.setup();
    const voegToe = weigert(velden);
    toon(voegToe);
    await screen.findByRole('heading', { level: 1, name: H1 });

    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));
    await screen.findByRole('alert');
    await user.click(screen.getByLabelText(BRUTO));

    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));

    await waitFor(() => expect(voegToe).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole('alert').closest('[tabindex="-1"]')).toHaveFocus());
  });

  it('shows a received amount above the annual amount at its field', async () => {
    const user = userEvent.setup();
    toon(weigert(teVeel));
    await screen.findByRole('heading', { level: 1, name: H1 });

    await vulIn(user, { [BRUTO]: '5000', [ONTVANGEN]: '6000' });
    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));

    const melding = 'Het ontvangen bedrag kan niet hoger zijn dan het bedrag over heel 2026.';
    const samenvatting = await screen.findByRole('alert');
    expect(within(samenvatting).getByRole('link', { name: melding })).toBeInTheDocument();
    expect(screen.getByLabelText(ONTVANGEN)).toHaveAccessibleDescription(melding);
    expect(screen.getByLabelText(BRUTO)).not.toHaveAttribute('aria-invalid');
  });

  it('shows a message for the choice at the radio group, and links to its first option', async () => {
    const user = userEvent.setup();
    // The contract's examples have no message for the choice; the API's text (Task 11).
    const melding = 'Kies Ja, Nee of Weet ik niet.';
    toon(weigert({ ...velden, fouten: [{ veld: 'lhkStatus', melding }] }));
    await screen.findByRole('heading', { level: 1, name: H1 });

    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));

    const samenvatting = await screen.findByRole('alert');
    const link = within(samenvatting).getByRole('link', { name: melding });
    const groep = screen.getByRole('group', { name: LHK });
    expect(groep).toHaveAccessibleDescription(melding);
    for (const radio of within(groep).getAllByRole('radio')) {
      expect(radio).toHaveAttribute('aria-invalid', 'true');
    }
    expect(link).toHaveAttribute('href', `#${within(groep).getByLabelText('Ja').id}`);
    await expectNoAxeViolations(document.body);
  });

  it("shows another failure's title and burgerActie in the summary, without links", async () => {
    const user = userEvent.setup();
    const probleem = Probleem.parse(contractExample('addInkomsten', 500));
    toon(weigert(probleem));
    await screen.findByRole('heading', { level: 1, name: H1 });

    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));

    const samenvatting = await screen.findByRole('alert');
    expect(samenvatting).toHaveTextContent(probleem.title);
    expect(samenvatting).toHaveTextContent(probleem.burgerActie);
    expect(within(samenvatting).queryAllByRole('link')).toHaveLength(0);
    expect(screen.getByLabelText(BRUTO)).not.toHaveAttribute('aria-invalid');
    await expectNoAxeViolations(document.body);
  });
});
