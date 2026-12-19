// @vitest-environment jsdom
// Screen 8, Uw volgende stap (spec, "8. Uw volgende stap", "Shared states"), from the contract's
// examples of GET /prognoses/2026. Every action is the API's: which, in what order, its title,
// text, link text and address. The page shows each as a card and chooses nothing by status or by
// type; a link to a page of this site goes through the router, one to an external page is marked
// as external.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { Probleem, Prognose } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { geenMelding, metFictieveRegels, verwachtMeldingVoorBedragen } from '../test/regelversie';
import { mislukteGegevens, renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import { VolgendeStapPage } from './VolgendeStapPage';

const voorbeelden = contractExamples('getPrognose', 200);
const bram = Prognose.parse(voorbeelden.bram);
const lhOntbreekt = Prognose.parse(voorbeelden['lh-ontbreekt']);

const H1 = 'Uw volgende stap';
const STAP = 'Stap 8 van 8: Vervolgstappen';
const SLOT = 'De Persoonlijke Assistent verandert zelf niets. U beslist wat u doet.';
// The marker after a no-break space, which joins the icon to the last word (ExterneLink).
const EXTERN = '\u00a0(externe website)';

const CONTROLEER = 'Controleer uw loonheffingskorting';
const CONTROLEER_TEKST =
  'Uw loonheffingskorting staat bij SVB, Metabo BV en Recycle Steel BV aan. Laat hem alleen bij één instantie aanstaan. Neem contact op met de andere instanties en vraag of zij de korting uitzetten.';
const OVERWEEG = 'Overweeg een voorlopige aanslag';
const OVERWEEG_TEKST =
  'Bekijk bij de Belastingdienst of aanvragen of aanpassen passend is. Dan betaalt u in termijnen in plaats van in één keer.';
const LATER = 'Bereken later opnieuw';
const LATER_TEKST =
  'Nieuwe brongegevens kunnen uw prognose veranderen. Kom terug als u een nieuwe uitkeringsspecificatie krijgt.';
const VRAAG = 'Vraag de ontbrekende gegevens op';
const VRAAG_TEKST =
  'Vraag Metabo BV om een uitkeringsspecificatie. Daar staat op hoeveel loonheffing is ingehouden. Bereken daarna opnieuw.';
const BEGIN = 'Terug naar het begin';

const toon = (prognose: unknown) =>
  renderPagina({
    patroon: '/volgende-stap',
    pad: '/volgende-stap',
    data: { prognose },
    element: <VolgendeStapPage />,
  });

const main = () => screen.getByRole('main');
const kaartTitels = () =>
  within(main())
    .getAllByRole('heading', { level: 2 })
    .map((kop) => kop.textContent);

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('VolgendeStapPage', () => {
  it('shows step 8 of 8 above the H1, back to the scenarios, and no next step', async () => {
    toon(Promise.resolve(bram));

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/scenarios');
    await screen.findByRole('region', { name: CONTROLEER });
    // The last step: `Terug naar het begin` is not the next step.
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it("shows Bram's three actions as cards, in the API's order, with their texts and links", async () => {
    toon(Promise.resolve(bram));

    await screen.findByRole('region', { name: CONTROLEER });
    expect(kaartTitels()).toEqual([CONTROLEER, OVERWEEG, LATER]);

    const controleer = screen.getByRole('region', { name: CONTROLEER });
    expect(within(controleer).getByText(CONTROLEER_TEKST)).toBeVisible();
    expect(
      within(controleer).getByRole('link', { name: `Meer over de loonheffingskorting${EXTERN}` })
    ).toHaveAttribute('href', bram.acties[0]!.href);

    const overweeg = screen.getByRole('region', { name: OVERWEEG });
    expect(within(overweeg).getByText(OVERWEEG_TEKST)).toBeVisible();
    expect(
      within(overweeg).getByRole('link', { name: `Naar de Belastingdienst${EXTERN}` })
    ).toHaveAttribute('href', bram.acties[1]!.href);

    const later = screen.getByRole('region', { name: LATER });
    expect(within(later).getByText(LATER_TEKST)).toBeVisible();
    // A page of this site: not marked as external.
    expect(within(later).getByRole('link', { name: BEGIN })).toHaveAttribute('href', '/');

    // Every link opens in the same tab.
    for (const link of within(main()).getAllByRole('link')) {
      expect(link).not.toHaveAttribute('target');
    }
    await expectNoAxeViolations(document.body);
  });

  it('closes with the sentence that the assistant changes nothing itself', async () => {
    toon(Promise.resolve(bram));

    await screen.findByRole('region', { name: CONTROLEER });
    const slot = screen.getByText(SLOT);
    // After the cards.
    const laatste = screen.getByRole('region', { name: LATER });
    expect(laatste.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('goes back to the start with the router', async () => {
    const router = toon(Promise.resolve(bram));

    await userEvent.click(await screen.findByRole('link', { name: BEGIN }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('under NIET_BEREKENBAAR shows the actions the API sends, and no amount (lh-ontbreekt)', async () => {
    toon(Promise.resolve(lhOntbreekt));

    await screen.findByRole('region', { name: VRAAG });
    expect(kaartTitels()).toEqual([VRAAG, LATER]);
    expect(
      within(screen.getByRole('region', { name: VRAAG })).getByText(VRAAG_TEKST)
    ).toBeVisible();
    expect(
      within(screen.getByRole('region', { name: LATER })).getByRole('link', { name: BEGIN })
    ).toHaveAttribute('href', '/');
    expect(screen.getByText(SLOT)).toBeVisible();
    expect(main().textContent).not.toContain('€');
    await expectNoAxeViolations(document.body);
  });

  it('shows an action without its link when the API sends none', async () => {
    const zonderLink = Prognose.parse({
      ...(voorbeelden.bram as object),
      acties: [{ type: 'nieuw', titel: 'Een nieuwe actie', tekst: 'Een tekst.' }],
    });
    toon(Promise.resolve(zonderLink));

    const kaart = await screen.findByRole('region', { name: 'Een nieuwe actie' });
    expect(within(kaart).getByText('Een tekst.')).toBeVisible();
    expect(within(kaart).queryByRole('link')).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('shows the H1 at once and the data loading', async () => {
    const gegevens = wachtendeGegevens<Prognose>();
    toon(gegevens.promise);

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    expect(kop).toHaveAccessibleDescription(STAP);
    const laden = screen.getByRole('status');
    expect(laden).toHaveTextContent('Gegevens laden…');
    expect(laden).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('region', { name: CONTROLEER })).toBeNull();
    // Static page copy, true in every state (Task 32 review M4).
    expect(screen.getByText(SLOT)).toBeVisible();
    await expectNoAxeViolations(document.body);

    await act(async () => {
      gegevens.resolve(bram);
      await gegevens.promise;
    });
    expect(await screen.findByRole('region', { name: CONTROLEER })).toBeInTheDocument();
    expect(screen.queryByText('Gegevens laden…')).toBeNull();
  });

  it("shows the API's 503 when the calculation is not available", async () => {
    const probleem = Probleem.parse(contractExample('getPrognose', 503));
    toon(mislukteGegevens(new ApiError(probleem)));

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent('De berekening is nu niet beschikbaar');
    expect(screen.getByText('Probeer het over een paar minuten opnieuw.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: H1 })).toHaveAccessibleDescription(STAP);
    expect(screen.queryByRole('region', { name: CONTROLEER })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    expect(screen.getByText(SLOT)).toBeVisible();
    expect(main().textContent).not.toContain('€');
    await expectNoAxeViolations(document.body);
  });

  it('says before the first amount that the rules are fictional, when they are', async () => {
    toon(Promise.resolve(metFictieveRegels(bram)));

    await verwachtMeldingVoorBedragen();
    await expectNoAxeViolations(document.body);
  });

  it('shows no such notice with the current rules', async () => {
    toon(Promise.resolve(bram));
    await waitFor(() => expect(screen.queryByText('Gegevens laden…')).toBeNull());

    expect(geenMelding()).toBe(true);
  });
});
