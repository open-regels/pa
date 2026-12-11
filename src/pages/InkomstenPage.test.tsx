// @vitest-environment jsdom
// Screen 2, Deze inkomsten hebben we gevonden (spec, "2. Deze inkomsten hebben we gevonden" and
// "Shared states"), from the contract's examples of GET /inkomsten. The page presents what the
// API sends: the amounts, the labels, the missing items, the total, the action that adds a source
// and whether the list is confirmed are all the API's.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { Inkomsten, Probleem } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { mislukteGegevens, renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import {
  inkomstenAction,
  inkomstenOpnieuwLaden,
  InkomstenPage,
  LIJFRENTE_TOEGEVOEGD,
} from './InkomstenPage';

const voorbeelden = contractExamples('listInkomsten', 200);
const bram = Inkomsten.parse(voorbeelden.bram);
const metLijfrente = Inkomsten.parse(voorbeelden['bram-met-lijfrente']);
const lhOntbreekt = Inkomsten.parse(voorbeelden['lh-ontbreekt']);

const H1 = 'Deze inkomsten hebben we gevonden';
const STAP = 'Stap 2 van 8: Inkomstenbronnen';
const AANVULLEN = 'Krijgt u nog een andere uitkering, bijvoorbeeld een lijfrente?';
const BEVESTIGD = 'U hebt bevestigd dat dit al uw inkomsten zijn.';
const VRAAG = 'Zijn dit al uw inkomsten over 2026?';

const toon = (
  inkomsten: unknown,
  opties: { bevestig?: () => Promise<void>; state?: unknown } = {}
) =>
  renderPagina({
    patroon: '/inkomsten',
    pad: '/inkomsten',
    data: { inkomsten },
    action: () => inkomstenAction(opties.bevestig),
    shouldRevalidate: inkomstenOpnieuwLaden,
    state: opties.state,
    element: <InkomstenPage />,
  });

const kaart = (naam: string) => screen.getByRole('region', { name: naam });

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InkomstenPage', () => {
  it('shows the step above the H1, describing it, and the subtitle', async () => {
    toon(Promise.resolve(bram));

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/situatie');
    expect(screen.getByText('Belastingjaar 2026 · bedragen zijn voorbeelden')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it("shows one card per source, in the API's order, with its amounts, label and source", async () => {
    toon(Promise.resolve(bram));
    await screen.findByRole('region', { name: 'AOW — SVB' });

    const titels = screen.getAllByRole('heading', { level: 2 }).map((kop) => kop.textContent);
    expect(titels).toEqual([
      'AOW — SVB',
      'Pensioen — Metabo BV',
      'Pensioen — Recycle Steel BV',
      AANVULLEN,
    ]);
    const regels = [
      ['AOW — SVB', '€ 12.000', '€ 8.300', '€ 3.700'],
      ['Pensioen — Metabo BV', '€ 20.000', '€ 13.850', '€ 6.150'],
      ['Pensioen — Recycle Steel BV', '€ 18.000', '€ 12.500', '€ 5.500'],
    ] as const;
    for (const [naam, heelJaar, ontvangen, verwacht] of regels) {
      const bron = within(kaart(naam));
      expect(bron.getByText(heelJaar)).toBeInTheDocument();
      expect(bron.getByText('ACTUEEL')).toBeInTheDocument();
      expect(
        bron.getByText(`Al ontvangen tot en met 31 augustus 2026: ${ontvangen}`)
      ).toBeInTheDocument();
      expect(bron.getByText(`Nog verwacht: ${verwacht}`)).toBeInTheDocument();
      expect(
        bron.getByText('Bron: UWV Polisadministratie · peildatum 31 augustus 2026')
      ).toBeInTheDocument();
    }
  });

  it('shows the AANVULLEN card from the API, the total and the confirm button', async () => {
    toon(Promise.resolve(bram));

    const aanvullen = within(await screen.findByRole('region', { name: AANVULLEN }));
    expect(aanvullen.getByText('AANVULLEN')).toBeInTheDocument();
    expect(
      aanvullen.getByText(
        'Een lijfrente van een bank of verzekeraar staat niet in de gegevens die wij kunnen ophalen. Vul hem zelf aan. Dan klopt de berekening beter.'
      )
    ).toBeInTheDocument();
    expect(aanvullen.getByRole('link', { name: 'Inkomsten toevoegen' })).toHaveAttribute(
      'href',
      '/inkomsten/toevoegen'
    );
    expect(screen.getByText('Totaal bruto jaarinkomen').closest('p')).toHaveTextContent(
      /^Totaal bruto jaarinkomen\s€\s50\.000$/
    );
    expect(screen.getByText(VRAAG)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inkomsten bevestigen' })).toBeInTheDocument();
    expect(screen.queryByText(BEVESTIGD)).toBeNull();
    expect(screen.queryByText('De lijfrente is toegevoegd.')).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('Inkomsten bevestigen posts the confirmation and goes to /loonheffingskorting', async () => {
    const user = userEvent.setup();
    const bevestig = vi.fn(() => Promise.resolve());
    const router = toon(Promise.resolve(bram), { bevestig });

    await user.click(await screen.findByRole('button', { name: 'Inkomsten bevestigen' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/loonheffingskorting'));
    expect(bevestig).toHaveBeenCalledTimes(1);
  });

  it("shows the API's error at the button when the confirmation fails, and stays", async () => {
    const user = userEvent.setup();
    const probleem = Probleem.parse(contractExample('bevestigInkomsten', 500));
    const bevestig = vi.fn(() => Promise.reject(new ApiError(probleem)));
    const router = toon(Promise.resolve(bram), { bevestig });

    const knop = await screen.findByRole('button', { name: 'Inkomsten bevestigen' });
    await user.click(knop);

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent(probleem.title);
    expect(melding).toHaveTextContent(probleem.burgerActie);
    expect(router.state.location.pathname).toBe('/inkomsten');
    // The data is not loaded again, so the cards and the button stay where they were.
    expect(screen.getByRole('button', { name: 'Inkomsten bevestigen' })).toBe(knop);
    expect(screen.getByText('€ 12.000')).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('after adding a lijfrente, shows the alert, the self-declared card and the new total', async () => {
    toon(Promise.resolve({ ...metLijfrente, compleetBevestigd: false }), {
      state: LIJFRENTE_TOEGEVOEGD,
    });

    const lijfrente = within(
      await screen.findByRole('region', { name: 'Lijfrente — Verzekeraar Zekerheid' })
    );
    expect(screen.getByText('De lijfrente is toegevoegd.')).toBeInTheDocument();
    expect(lijfrente.getByText('€ 5.000')).toBeInTheDocument();
    expect(lijfrente.getByText('DOOR U OPGEGEVEN')).toBeInTheDocument();
    expect(
      lijfrente.getByText('Al ontvangen tot en met 31 augustus 2026: € 3.350')
    ).toBeInTheDocument();
    expect(lijfrente.getByText('Nog verwacht: € 1.650')).toBeInTheDocument();
    // A source the citizen added has no source of its own (contract, Bron).
    expect(lijfrente.queryByText(/^Bron:/)).toBeNull();
    expect(screen.getByText('Totaal bruto jaarinkomen').closest('p')).toHaveTextContent(
      /€\s55\.000$/
    );
    // The card that adds a source stays, so a second one can be added.
    expect(screen.getByRole('region', { name: AANVULLEN })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inkomsten bevestigen' })).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  // Review M3: the alert shows once. The page clears it from its history entry, so Back and a
  // reload do not show it again, without loading the data again or moving focus.
  it('clears the alert from the history entry once it is shown, keeping it on screen', async () => {
    const loader = vi.fn(() => ({ inkomsten: Promise.resolve(metLijfrente) }));
    const router = renderPagina({
      patroon: '/inkomsten',
      pad: '/inkomsten',
      loader,
      shouldRevalidate: inkomstenOpnieuwLaden,
      state: LIJFRENTE_TOEGEVOEGD,
      element: <InkomstenPage />,
    });

    expect(await screen.findByText('De lijfrente is toegevoegd.')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(router.state.location.pathname).toBe('/inkomsten');
    expect(screen.getByText('De lijfrente is toegevoegd.')).toBeInTheDocument();
    expect(await screen.findByText('€ 55.000')).toBeInTheDocument();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { level: 1, name: H1 })).toHaveFocus();
  });

  it('shows no alert on an entry whose state was cleared (Back, reload)', async () => {
    toon(Promise.resolve(metLijfrente), { state: null });

    expect(await screen.findByText('€ 55.000')).toBeInTheDocument();
    expect(screen.queryByText('De lijfrente is toegevoegd.')).toBeNull();
  });

  it('once confirmed, says so and offers Verder instead of the confirm button', async () => {
    toon(Promise.resolve(metLijfrente));

    expect(await screen.findByText(BEVESTIGD)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Verder' })).toHaveAttribute(
      'href',
      '/loonheffingskorting'
    );
    expect(screen.queryByRole('button', { name: 'Inkomsten bevestigen' })).toBeNull();
    expect(screen.queryByText(VRAAG)).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  // Owner's decision of 11 December 2026 (next-step link): no `Volgende stap ›` while moving on
  // is the confirmation (a POST); once confirmed, to where `Verder` leads.
  it('shows no Volgende stap while Inkomsten bevestigen is the way on', async () => {
    toon(Promise.resolve(bram));

    expect(await screen.findByRole('button', { name: 'Inkomsten bevestigen' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toBeInTheDocument();
  });

  it('once confirmed, links Volgende stap to where Verder leads', async () => {
    toon(Promise.resolve(metLijfrente));

    const verder = await screen.findByRole('link', { name: 'Verder' });
    const volgende = await screen.findByRole('link', { name: 'Volgende stap' });
    expect(volgende).toHaveAttribute('href', '/loonheffingskorting');
    expect(volgende).toHaveAttribute('href', verder.getAttribute('href'));
    await expectNoAxeViolations(document.body);
  });

  it('names the missing item on an ONVOLLEDIG card', async () => {
    toon(Promise.resolve(lhOntbreekt));

    const metabo = within(await screen.findByRole('region', { name: 'Pensioen — Metabo BV' }));
    expect(metabo.getByText('ONVOLLEDIG')).toBeInTheDocument();
    expect(metabo.getByText('Ingehouden loonheffing ontbreekt.')).toBeInTheDocument();
    expect(within(kaart('AOW — SVB')).queryByText('Ingehouden loonheffing ontbreekt.')).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('shows the H1 and the subtitle at once and the data loading', async () => {
    const gegevens = wachtendeGegevens<Inkomsten>();
    toon(gegevens.promise);

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByText('Belastingjaar 2026 · bedragen zijn voorbeelden')).toBeInTheDocument();
    const laden = screen.getByRole('status');
    expect(laden).toHaveTextContent('Gegevens laden…');
    expect(laden).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('button', { name: 'Inkomsten bevestigen' })).toBeNull();
    await expectNoAxeViolations(document.body);

    await act(async () => {
      gegevens.resolve(bram);
      await gegevens.promise;
    });
    expect(await screen.findByText('€ 12.000')).toBeInTheDocument();
    expect(screen.queryByText('Gegevens laden…')).toBeNull();
  });

  it("shows the API's error in the card, under the H1", async () => {
    const probleem = Probleem.parse(contractExample('listInkomsten', 500));
    toon(mislukteGegevens(new ApiError(probleem)));

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent(probleem.title);
    expect(screen.getByText(probleem.burgerActie)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: H1 })).toHaveAccessibleDescription(STAP);
    expect(screen.queryByRole('button', { name: 'Inkomsten bevestigen' })).toBeNull();
    await expectNoAxeViolations(document.body);
  });
});
