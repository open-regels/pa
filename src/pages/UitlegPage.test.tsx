// @vitest-environment jsdom
// Screen 6, Uw belasting uitgelegd (spec, "6. Uw belasting uitgelegd", "Shared states" and
// "Statuses and their effect"), from the contract's examples of GET /prognoses/2026, section
// `uitleg`. The four step titles are the page's (wireframe 06); every step's text, with its
// amounts or, under NIET_BEREKENBAAR, without them, is the API's.
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { Probleem, Prognose } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { geenMelding, metFictieveRegels, verwachtMeldingVoorBedragen } from '../test/regelversie';
import { mislukteGegevens, renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import { UitlegPage } from './UitlegPage';

const voorbeelden = contractExamples('getPrognose', 200);
const bram = Prognose.parse(voorbeelden.bram);
const lhOntbreekt = Prognose.parse(voorbeelden['lh-ontbreekt']);

const H1 = 'Uw belasting uitgelegd';
const STAP = 'Stap 6 van 8: Uitleg berekening';
const KNOP = 'Gebruikte gegevens en regels';
const VERGELIJK = 'Vergelijk wat u kunt doen';
const NAAR_VOLGENDE = 'Naar uw volgende stap';

const TITELS = [
  '1. Inkomsten worden samengevoegd',
  '2. Tarieven werken over het totaal',
  '3. Heffingskortingen kunnen afnemen',
  '4. Voorheffingen worden verrekend',
];

// Spec 6, with Bram's figures, as the contract's example gives them.
const BRAM = [
  'De berekening kijkt naar al uw inkomsten samen: € 55.000 in 2026. Elke instantie ziet alleen haar eigen uitkering.',
  'Over de eerste € 38.883 betaalt u 17,85%. Over wat u daarboven verdient betaalt u 37,56%. Elke instantie rekent alleen met het lage tarief, omdat zij uw andere inkomsten niet ziet.',
  'Hoe hoger uw inkomen, hoe minder korting u krijgt. Uw algemene heffingskorting is € 748,82 en uw ouderenkorting € 717,30. De instanties gaan uit van de volle korting.',
  'Wat de instanties al hebben ingehouden, trekken we af van wat u moet betalen. Dat is € 3.560,05.',
];

const toon = (prognose: unknown) =>
  renderPagina({
    patroon: '/uitleg',
    pad: '/uitleg',
    data: { prognose },
    element: <UitlegPage />,
  });

const gewoon = (tekst: string | null | undefined) => (tekst ?? '').replace(/\s/g, ' ');
const main = () => screen.getByRole('main');

/** The ordered list of steps: each item's heading and its text. */
const stappen = () => {
  const lijst = screen.getByRole('list');
  expect(lijst.tagName).toBe('OL');
  return within(lijst)
    .getAllByRole('listitem')
    .map((stap) => [
      within(stap).getByRole('heading', { level: 2 }).textContent,
      gewoon(stap.querySelector('p')?.textContent),
    ]);
};

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('UitlegPage', () => {
  it('shows the step above the H1, describing it', async () => {
    toon(Promise.resolve(bram));

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/prognose');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it("shows four numbered steps with the API's texts and Bram's figures (INDICATIEF)", async () => {
    toon(Promise.resolve(bram));
    await screen.findByRole('list');

    expect(stappen()).toEqual(TITELS.map((titel, index) => [titel, BRAM[index]]));
    await expectNoAxeViolations(document.body);
  });

  // Owner's decision of 11 December 2026 (Task 30): a second button on to step 7, as screen 5's,
  // and Volgende stap to the same address.
  it('offers Gebruikte gegevens en regels and Vergelijk wat u kunt doen; Volgende stap as the second', async () => {
    toon(Promise.resolve(bram));

    expect(await screen.findByRole('link', { name: KNOP })).toHaveAttribute(
      'href',
      '/uitleg/gegevens-en-regels'
    );
    const verder = screen.getByRole('link', { name: VERGELIJK });
    expect(verder).toHaveAttribute('href', '/scenarios');
    const volgende = await screen.findByRole('link', { name: 'Volgende stap' });
    expect(volgende).toHaveAttribute('href', '/scenarios');
    expect(screen.queryByRole('link', { name: NAAR_VOLGENDE })).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it("under NIET_BEREKENBAAR shows the API's general texts, without amounts, and the same way on", async () => {
    toon(Promise.resolve(lhOntbreekt));
    await screen.findByRole('list');

    expect(stappen()).toEqual(
      TITELS.map((titel, index) => [titel, lhOntbreekt.uitleg[index]?.tekst])
    );
    expect(screen.getByRole('list').textContent).not.toContain('€');
    expect(main().textContent).not.toContain('€');
    expect(screen.getByRole('link', { name: KNOP })).toHaveAttribute(
      'href',
      '/uitleg/gegevens-en-regels'
    );
    // Every status follows the same route, 5 → 6 → 7 → 8 (owner, one route).
    expect(screen.getByRole('link', { name: VERGELIJK })).toHaveAttribute('href', '/scenarios');
    expect(screen.queryByRole('link', { name: NAAR_VOLGENDE })).toBeNull();
    expect(await screen.findByRole('link', { name: 'Volgende stap' })).toHaveAttribute(
      'href',
      '/scenarios'
    );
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
    expect(screen.queryByRole('link', { name: KNOP })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    await expectNoAxeViolations(document.body);

    await act(async () => {
      gegevens.resolve(bram);
      await gegevens.promise;
    });
    expect(await screen.findByRole('list')).toBeInTheDocument();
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
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('link', { name: KNOP })).toBeNull();
    expect(screen.queryByRole('link', { name: VERGELIJK })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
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
