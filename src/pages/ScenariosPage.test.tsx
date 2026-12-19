// @vitest-environment jsdom
// Screen 7, Wat gebeurt er als u uw situatie aanpast? (spec, "7. Wat gebeurt er als u uw situatie
// aanpast?", "Shared states" and "Statuses and their effect"), from the contract's examples of
// GET /prognoses/2026. Every amount, B's text for the change per month, the number of instalments,
// the choosable payers and the default are the API's; the page presents them and computes nothing.
// Scenario B's payer travels in the URL (`?instantie=<bronId>`) through a GET form.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { Probleem, Prognose } from '../api/schemas';
import { GEEN_VERBINDING, VERBINDING_CONTROLEREN } from '../api/teksten';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { geenMelding, metFictieveRegels, verwachtMeldingVoorBedragen } from '../test/regelversie';
import { mislukteGegevens, renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import { scenariosLoader, ScenariosPage } from './ScenariosPage';

const voorbeelden = contractExamples('getPrognose', 200);
const bram = Prognose.parse(voorbeelden.bram);
const lhkOnbekend = Prognose.parse(voorbeelden['lhk-onbekend']);
const lhOntbreekt = Prognose.parse(voorbeelden['lh-ontbreekt']);
const nietGevonden = Probleem.parse(contractExamples('getPrognose', 404).instantie);
const onleesbaar = Probleem.parse(contractExample('getPrognose', 400));
const operatonWeg = Probleem.parse(contractExample('getPrognose', 503));
// As src/api/client.ts makes it when the API cannot be reached at all.
const geenVerbinding = { status: 0, title: GEEN_VERBINDING, burgerActie: VERBINDING_CONTROLEREN };

const [A, B, C] = bram.scenarios;
if (!A || !B || !C) throw new Error('The bram example has no scenarios A, B and C');

// Scenario B with the credit at Metabo BV: the contract has no example for another payer, so
// Bram's answer with B's text and balance as the decision could give them. The page adds nothing
// up, so they need not match.
const metMetabo: Prognose = {
  ...bram,
  scenarios: [
    A,
    {
      ...B,
      instantie: 'b-7m2x',
      tekst: 'Vanaf september wordt er per maand € 136,81 minder ingehouden.',
      extraInhoudingPerMaand: -136.81,
      extraInhoudingSoort: 'MINDER',
      extraInhoudingBedrag: 136.81,
      saldo: { soort: 'BIJBETALEN', bedrag: 11182.73 },
    },
    C,
  ],
};

// Nothing due (spec 7): the decision gives no provisional assessment, so the API leaves out C's
// amounts (contract, Scenario). No contract example has it: Bram's answer with C's amounts left
// out.
const nietsTeBetalen: Prognose = {
  ...bram,
  scenarios: [A, B, { code: 'C', soort: 'SIMULATIE', titel: C.titel }],
};

const H1 = 'Wat gebeurt er als u uw situatie aanpast?';
const STAP = "Stap 7 van 8: Scenario's";
const SIMULATIE =
  'Dit is een simulatie. Er verandert niets bij uw instanties of bij de Belastingdienst.';
const KAART_A = 'A — Huidige situatie';
const KAART_B = 'B — Korting bij één instantie';
const KAART_C = 'C — Voorlopige aanslag';
const OMSCHRIJVING_A = 'Loonheffingskorting bij meerdere instanties actief.';
const OMSCHRIJVING_B = 'Simuleer inhouding bij één gekozen instantie.';
const OMSCHRIJVING_C = 'Verken periodieke betaling gedurende het jaar.';
const VRAAG = 'Bij welke instantie houdt u de korting?';
const BEREKEN = 'Bereken opnieuw';
const B_TEKST = 'Vanaf september wordt er per maand € 519,88 meer ingehouden.';
const AANSLAG =
  'Voorlopige aanslag: € 10.635,49, in 4 termijnen van ongeveer € 2.658,87 (september tot en met december).';
const C_SALDO = 'Te betalen bij de jaarafrekening: ongeveer € 0,00.';
const ECHTE_BEDRAG = 'De Belastingdienst bepaalt het echte bedrag en de termijnen.';
const NIETS_NODIG =
  'U hoeft waarschijnlijk niets bij te betalen. Een voorlopige aanslag is dan niet nodig.';
const WAARSCHUWING =
  "Wijziging in inhouding is niet hetzelfde als lagere totale jaarbelasting. Uw belasting over 2026 blijft in alle scenario's € 11.528,04. Er verandert alleen wanneer u betaalt.";
const NAAR_VOLGENDE = 'Naar uw volgende stap';
const ONTBREEKT = 'Metabo BV heeft niet doorgegeven hoeveel loonheffing is ingehouden.';
const NIET_MEEGEREKEND =
  'Bij Recycle Steel BV weten we niet of de korting nu aanstaat. Het effect daar is niet meegerekend.';

type Lees = (instantie?: string) => Promise<Prognose>;

/** The page on its route with its real loader, reading the API through `lees`. */
const toon = (lees: Lees, pad = '/scenarios') =>
  renderPagina({
    patroon: '/scenarios',
    pad,
    loader: ({ request }) => scenariosLoader(request, lees),
    element: <ScenariosPage />,
  });

/** The page with one answer for every call, as a loader's promise. */
const toonMet = (prognose: Promise<Prognose>) => toon(() => prognose);

// Text with Intl's no-break spaces as ordinary ones.
const gewoon = (tekst: string | null | undefined) => (tekst ?? '').replace(/\s/g, ' ');
const kaart = (naam: string) => screen.getByRole('region', { name: naam });
const main = () => screen.getByRole('main');
/** Every live region in `element`: by `aria-live` or by an implicitly live role. */
const liveRegios = (element: HTMLElement) =>
  Array.from(
    element.querySelectorAll<HTMLElement>(
      '[aria-live], [role="status"], [role="alert"], [role="log"]'
    )
  );
const tekstIn = (element: HTMLElement, tekst: string) =>
  within(element).getByText(tekst, { normalizer: gewoon });

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('scenariosLoader', () => {
  it('asks for the forecast without a payer when the URL has none', async () => {
    const lees = vi.fn<Lees>(() => Promise.resolve(bram));
    await scenariosLoader(new Request('http://localhost/scenarios'), lees).prognose;
    expect(lees).toHaveBeenCalledWith(undefined);
  });

  it("passes the URL's instantie to the API as it is, in one call when the API accepts it", async () => {
    const lees = vi.fn<Lees>(() => Promise.resolve(bram));
    const gegevens = scenariosLoader(
      new Request('http://localhost/scenarios?instantie=b-7m2x'),
      lees
    );
    await expect(gegevens.prognose).resolves.toBe(bram);
    await expect(gegevens.kader).resolves.toBe(bram);
    expect(lees.mock.calls).toEqual([['b-7m2x']]);
  });

  it.each([
    ['404', 'b-zzzz', () => new ApiError(nietGevonden)],
    ['400', 'b-ZZ', () => new ApiError(onleesbaar)],
  ])(
    'asks once more without the instantie for the frame when the API refuses it (%s)',
    async (_status, instantie, fout) => {
      const weigering = fout();
      const lees = vi.fn<Lees>((gevraagd) =>
        gevraagd === undefined ? Promise.resolve(bram) : Promise.reject(weigering)
      );
      const gegevens = scenariosLoader(
        new Request(`http://localhost/scenarios?instantie=${instantie}`),
        lees
      );
      await expect(gegevens.prognose).rejects.toBe(weigering);
      await expect(gegevens.kader).resolves.toBe(bram);
      expect(lees.mock.calls).toEqual([[instantie], []]);
    }
  );

  it.each([
    ['503, the rule engine is not reachable', () => new ApiError(operatonWeg)],
    ['a network error (status 0)', () => new ApiError(geenVerbinding)],
  ])(
    'makes no second call for any other failure, %s: the frame gets the same error',
    async (_soort, fout) => {
      const mislukt = fout();
      const lees = vi.fn<Lees>(() => Promise.reject(mislukt));
      const gegevens = scenariosLoader(
        new Request('http://localhost/scenarios?instantie=b-7m2x'),
        lees
      );
      await expect(gegevens.prognose).rejects.toBe(mislukt);
      await expect(gegevens.kader).rejects.toBe(mislukt);
      expect(lees.mock.calls).toEqual([['b-7m2x']]);
    }
  );
});

describe('ScenariosPage', () => {
  it('shows the step above the H1, describing it, and says it is a simulation', async () => {
    toonMet(Promise.resolve(bram));

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/uitleg');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText(SIMULATIE)).toBeInTheDocument();
  });

  it('shows three cards, each with its label and its description', async () => {
    toonMet(Promise.resolve(bram));

    await screen.findByRole('region', { name: KAART_A });
    expect(screen.getAllByRole('heading', { level: 2 }).map((kop) => kop.textContent)).toEqual(
      expect.arrayContaining([KAART_A, KAART_B, KAART_C])
    );
    expect(within(kaart(KAART_A)).getByText('REFERENTIE')).toBeInTheDocument();
    expect(within(kaart(KAART_B)).getByText('SIMULATIE')).toBeInTheDocument();
    expect(within(kaart(KAART_C)).getByText('SIMULATIE')).toBeInTheDocument();
    expect(within(kaart(KAART_A)).getByText(OMSCHRIJVING_A)).toBeInTheDocument();
    expect(within(kaart(KAART_B)).getByText(OMSCHRIJVING_B)).toBeInTheDocument();
    expect(within(kaart(KAART_C)).getByText(OMSCHRIJVING_C)).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it("shows A's balance, B's text and balance and C's provisional assessment from the API", async () => {
    toonMet(Promise.resolve(bram));

    await screen.findByRole('region', { name: KAART_A });
    expect(
      tekstIn(kaart(KAART_A), 'Te betalen bij de jaarafrekening: € 10.635,49')
    ).toBeInTheDocument();
    expect(tekstIn(kaart(KAART_B), B_TEKST)).toBeInTheDocument();
    expect(
      tekstIn(kaart(KAART_B), 'Te betalen bij de jaarafrekening: € 8.555,97')
    ).toBeInTheDocument();
    expect(tekstIn(kaart(KAART_C), AANSLAG)).toBeInTheDocument();
    expect(tekstIn(kaart(KAART_C), C_SALDO)).toBeInTheDocument();
    expect(within(kaart(KAART_C)).getByText(ECHTE_BEDRAG)).toBeInTheDocument();
    expect(screen.queryByText(NIETS_NODIG)).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('shows the fixed warning with the annual tax from the API', async () => {
    toonMet(Promise.resolve(bram));

    const waarschuwing = await screen.findByText(WAARSCHUWING, { normalizer: gewoon });
    expect(document.querySelector('.utrecht-alert--warning')).toContainElement(waarschuwing);
    await expectNoAxeViolations(document.body);
  });

  it("offers a GET form in B with one radio per choosable payer, the API's default chosen", async () => {
    toonMet(Promise.resolve(bram));

    const groep = await screen.findByRole('group', { name: VRAAG });
    const formulier = groep.closest('form')!;
    expect(kaart(KAART_B)).toContainElement(formulier);
    expect(formulier).toHaveAttribute('method', 'get');
    expect(formulier).toHaveAttribute('action', '/scenarios');
    const keuzes = within(groep).getAllByRole('radio');
    expect(keuzes.map((keuze) => keuze.getAttribute('value'))).toEqual(
      bram.keuzeInstanties.map((instantie) => instantie.bronId)
    );
    expect(keuzes.every((keuze) => keuze.getAttribute('name') === 'instantie')).toBe(true);
    expect(within(groep).getByRole('radio', { name: 'SVB' })).toBeChecked();
    expect(within(groep).getByRole('radio', { name: 'Metabo BV' })).not.toBeChecked();
    expect(within(formulier).getByRole('button', { name: BEREKEN })).toHaveAttribute(
      'type',
      'submit'
    );
    await expectNoAxeViolations(document.body);
  });

  it("checks the URL's instantie", async () => {
    toon(() => Promise.resolve(metMetabo), '/scenarios?instantie=b-7m2x');

    const groep = await screen.findByRole('group', { name: VRAAG });
    expect(within(groep).getByRole('radio', { name: 'Metabo BV' })).toBeChecked();
    expect(within(groep).getByRole('radio', { name: 'SVB' })).not.toBeChecked();
  });

  it("submits the choice in the URL, keeps the H1 and the form while B loads, and shows the API's new B", async () => {
    const gebruiker = userEvent.setup();
    const tweede = wachtendeGegevens<Prognose>();
    const lees = vi.fn<Lees>((instantie) =>
      instantie === undefined ? Promise.resolve(bram) : tweede.promise
    );
    const router = toon(lees);

    const groep = await screen.findByRole('group', { name: VRAAG });
    await gebruiker.click(within(groep).getByRole('radio', { name: 'Metabo BV' }));
    await gebruiker.click(screen.getByRole('button', { name: BEREKEN }));

    await waitFor(() => expect(router.state.location.search).toBe('?instantie=b-7m2x'));
    expect(lees).toHaveBeenLastCalledWith('b-7m2x');
    // While B loads: the H1, the form with the choice, and A and C stay; B shows the loading state.
    expect(screen.getByRole('heading', { level: 1, name: H1 })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Metabo BV' })).toBeChecked();
    // Announced once: B's result is the one live region in its card, with plain text inside.
    expect(liveRegios(kaart(KAART_B))).toHaveLength(1);
    expect(liveRegios(kaart(KAART_B))[0]).toHaveTextContent('Gegevens laden…');
    expect(within(kaart(KAART_B)).queryByText(B_TEKST)).toBeNull();
    expect(tekstIn(kaart(KAART_C), AANSLAG)).toBeInTheDocument();
    await expectNoAxeViolations(document.body);

    await act(async () => {
      tweede.resolve(metMetabo);
      await tweede.promise;
    });
    // The result is announced from a polite live region; focus stays on the button.
    const uitkomst = await within(kaart(KAART_B)).findByText(
      'Vanaf september wordt er per maand € 136,81 minder ingehouden.',
      { normalizer: gewoon }
    );
    expect(liveRegios(kaart(KAART_B))).toHaveLength(1);
    expect(liveRegios(kaart(KAART_B))[0]).toContainElement(uitkomst);
    expect(
      tekstIn(kaart(KAART_B), 'Te betalen bij de jaarafrekening: € 11.182,73')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: BEREKEN })).toHaveFocus();
    await expectNoAxeViolations(document.body);
  });

  it("checks the URL's choice again after going back in the history", async () => {
    const gebruiker = userEvent.setup();
    const router = toon((instantie) => Promise.resolve(instantie ? metMetabo : bram));

    const groep = await screen.findByRole('group', { name: VRAAG });
    await gebruiker.click(within(groep).getByRole('radio', { name: 'Metabo BV' }));
    await gebruiker.click(screen.getByRole('button', { name: BEREKEN }));
    await waitFor(() => expect(router.state.location.search).toBe('?instantie=b-7m2x'));

    await act(() => router.navigate(-1));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    // The radio is checked again in an effect after the new search renders; under a parallel run
    // the router can settle before that effect has run, so wait for the check rather than assume it.
    await waitFor(() => expect(within(groep).getByRole('radio', { name: 'SVB' })).toBeChecked());
    expect(await within(kaart(KAART_B)).findByText(B_TEKST, { normalizer: gewoon })).toBeVisible();
  });

  it.each([
    ['404, not a source of this tab', 'b-zzzz', nietGevonden],
    ['400, malformed', 'b-ZZ', onleesbaar],
  ])(
    "shows the API's refusal of the instantie in B only (%s), with the default to choose again",
    async (_soort, instantie, probleem) => {
      const gebruiker = userEvent.setup();
      const lees = vi.fn<Lees>((gevraagd) =>
        gevraagd === instantie ? mislukteGegevens(new ApiError(probleem)) : Promise.resolve(bram)
      );
      const router = toon(lees, `/scenarios?instantie=${instantie}`);

      // The page does not fail as a whole: A, C and the form come from the default answer.
      await screen.findByRole('region', { name: KAART_A });
      expect(
        tekstIn(kaart(KAART_A), 'Te betalen bij de jaarafrekening: € 10.635,49')
      ).toBeInTheDocument();
      expect(tekstIn(kaart(KAART_C), AANSLAG)).toBeInTheDocument();
      // B shows the API's texts in its one live region, without a retry of the same request.
      const b = kaart(KAART_B);
      expect(await within(b).findByText(probleem.title)).toBeInTheDocument();
      expect(within(b).getByText(probleem.burgerActie)).toBeInTheDocument();
      expect(liveRegios(b)).toHaveLength(1);
      expect(liveRegios(b)[0]).toHaveTextContent(probleem.title);
      expect(within(b).queryByRole('button', { name: 'Probeer opnieuw' })).toBeNull();
      expect(within(b).queryByText(B_TEKST)).toBeNull();
      // The way on: the form, with the API's default checked.
      expect(within(b).getByRole('radio', { name: 'SVB' })).toBeChecked();
      await expectNoAxeViolations(document.body);

      await gebruiker.click(within(b).getByRole('button', { name: BEREKEN }));
      await waitFor(() => expect(router.state.location.search).toBe('?instantie=b-3k9q'));
      expect(await within(b).findByText(B_TEKST, { normalizer: gewoon })).toBeVisible();
    }
  );

  it('offers Probeer opnieuw in B when B fails for another reason, announced once', async () => {
    const gebruiker = userEvent.setup();
    const probleem = Probleem.parse(contractExample('getPrognose', 503));
    let keer = 0;
    const lees = vi.fn<Lees>((instantie) => {
      if (instantie === undefined) return Promise.resolve(bram);
      keer += 1;
      return keer === 1 ? mislukteGegevens(new ApiError(probleem)) : Promise.resolve(metMetabo);
    });
    toon(lees);

    const groep = await screen.findByRole('group', { name: VRAAG });
    await gebruiker.click(within(groep).getByRole('radio', { name: 'Metabo BV' }));
    await gebruiker.click(screen.getByRole('button', { name: BEREKEN }));

    const b = kaart(KAART_B);
    expect(await within(b).findByText(probleem.title)).toBeInTheDocument();
    expect(liveRegios(b)).toHaveLength(1);
    expect(tekstIn(kaart(KAART_A), 'Te betalen bij de jaarafrekening: € 10.635,49')).toBeVisible();
    await expectNoAxeViolations(document.body);

    await gebruiker.click(within(b).getByRole('button', { name: 'Probeer opnieuw' }));
    expect(
      await within(b).findByText('Vanaf september wordt er per maand € 136,81 minder ingehouden.', {
        normalizer: gewoon,
      })
    ).toBeVisible();
  });

  it('says a provisional assessment is not needed when the API gives none', async () => {
    toonMet(Promise.resolve(nietsTeBetalen));

    await screen.findByRole('region', { name: KAART_C });
    expect(within(kaart(KAART_C)).getByText(NIETS_NODIG)).toBeInTheDocument();
    expect(within(kaart(KAART_C)).getByText(OMSCHRIJVING_C)).toBeInTheDocument();
    expect(within(kaart(KAART_C)).queryByText(/termijnen/)).toBeNull();
    expect(within(kaart(KAART_C)).queryByText(ECHTE_BEDRAG)).toBeNull();
    expect(kaart(KAART_C).textContent).not.toContain('€');
    await expectNoAxeViolations(document.body);
  });

  it.each([
    [
      'the provisional assessment',
      { voorlopigeAanslag: undefined },
      'Voorlopige aanslag: Niet bekend, in 4 termijnen van ongeveer € 2.658,87 (september tot en met december).',
    ],
    [
      'the number of instalments',
      { termijnen: undefined },
      'Voorlopige aanslag: € 10.635,49, in Niet bekend termijnen van ongeveer € 2.658,87 (september tot en met december).',
    ],
    [
      'the instalment',
      { termijnbedrag: undefined },
      'Voorlopige aanslag: € 10.635,49, in 4 termijnen van Niet bekend (september tot en met december).',
    ],
  ])(
    'writes Niet bekend when the API leaves out only %s, never that nothing is due',
    async (_veld, weg, zin) => {
      const deels: Prognose = { ...bram, scenarios: [A, B, { ...C, ...weg }] };
      toonMet(Promise.resolve(deels));

      await screen.findByRole('region', { name: KAART_C });
      expect(tekstIn(kaart(KAART_C), zin)).toBeInTheDocument();
      expect(tekstIn(kaart(KAART_C), C_SALDO)).toBeInTheDocument();
      expect(within(kaart(KAART_C)).getByText(ECHTE_BEDRAG)).toBeInTheDocument();
      expect(screen.queryByText(NIETS_NODIG)).toBeNull();
      await expectNoAxeViolations(document.body);
    }
  );

  it("shows in B the payers whose effect is not counted, with the API's reason", async () => {
    toonMet(Promise.resolve(lhkOnbekend));

    await screen.findByRole('region', { name: KAART_B });
    expect(within(kaart(KAART_B)).getByText(NIET_MEEGEREKEND)).toBeInTheDocument();
    expect(
      tekstIn(kaart(KAART_B), 'Vanaf september wordt er per maand € 274,44 meer ingehouden.')
    ).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('offers Naar uw volgende stap, and Volgende stap to the same address', async () => {
    toonMet(Promise.resolve(bram));

    const knop = await screen.findByRole('link', { name: NAAR_VOLGENDE });
    expect(knop).toHaveAttribute('href', '/volgende-stap');
    const volgende = await screen.findByRole('link', { name: 'Volgende stap' });
    expect(volgende).toHaveAttribute('href', knop.getAttribute('href'));
    await expectNoAxeViolations(document.body);
  });

  it('under NIET_BEREKENBAAR shows the three cards without amounts and what is missing', async () => {
    toonMet(Promise.resolve(lhOntbreekt));

    await screen.findByRole('region', { name: KAART_A });
    expect(within(kaart(KAART_A)).getByText(OMSCHRIJVING_A)).toBeInTheDocument();
    expect(within(kaart(KAART_B)).getByText(OMSCHRIJVING_B)).toBeInTheDocument();
    expect(within(kaart(KAART_C)).getByText(OMSCHRIJVING_C)).toBeInTheDocument();
    // The missing items as on screen 5, after the cards, as spec 7 lists them.
    const ontbreekt = screen.getByText(ONTBREEKT);
    const melding = document.querySelector('.utrecht-alert--warning') as HTMLElement;
    expect(melding).toContainElement(ontbreekt);
    expect(
      kaart(KAART_C).compareDocumentPosition(melding) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    // A heading after the cards' H2s (owner, Task 34); no level is skipped.
    expect(melding).toContainElement(
      screen.getByRole('heading', { level: 2, name: 'Wat ontbreekt er?' })
    );
    expect(screen.getAllByRole('heading').map((k) => k.tagName)).toEqual([
      'H1',
      'H2',
      'H2',
      'H2',
      'H2',
    ]);
    expect(main().textContent).not.toContain('€');
    expect(screen.queryByRole('group', { name: VRAAG })).toBeNull();
    expect(screen.queryByText(NIETS_NODIG)).toBeNull();
    const knop = screen.getByRole('link', { name: NAAR_VOLGENDE });
    expect(knop).toHaveAttribute('href', '/volgende-stap');
    expect(await screen.findByRole('link', { name: 'Volgende stap' })).toHaveAttribute(
      'href',
      '/volgende-stap'
    );
    await expectNoAxeViolations(document.body);
  });

  it('shows the H1 at once and the data loading', async () => {
    const gegevens = wachtendeGegevens<Prognose>();
    toonMet(gegevens.promise);

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    expect(kop).toHaveAccessibleDescription(STAP);
    const laden = screen.getByRole('status');
    expect(laden).toHaveTextContent('Gegevens laden…');
    expect(laden).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    await expectNoAxeViolations(document.body);

    await act(async () => {
      gegevens.resolve(bram);
      await gegevens.promise;
    });
    expect(await screen.findByRole('region', { name: KAART_B })).toBeInTheDocument();
    expect(screen.queryByText('Gegevens laden…')).toBeNull();
  });

  it("shows the page's 503 card for a URL instantie when the engine is down, in one call", async () => {
    const lees = vi.fn<Lees>(() => mislukteGegevens(new ApiError(operatonWeg)));
    toon(lees, '/scenarios?instantie=b-7m2x');

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent(operatonWeg.title);
    expect(screen.getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: KAART_B })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: H1 })).toHaveAccessibleDescription(STAP);
    expect(main().textContent).not.toContain('€');
    expect(lees.mock.calls).toEqual([['b-7m2x']]);
    await expectNoAxeViolations(document.body);
  });

  it("shows the API's 503 when the calculation is not available", async () => {
    const probleem = Probleem.parse(contractExample('getPrognose', 503));
    toonMet(mislukteGegevens(new ApiError(probleem)));

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent('De berekening is nu niet beschikbaar');
    expect(screen.getByText('Probeer het over een paar minuten opnieuw.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: H1 })).toHaveAccessibleDescription(STAP);
    expect(screen.queryByRole('link', { name: NAAR_VOLGENDE })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    expect(main().textContent).not.toContain('€');
    await expectNoAxeViolations(document.body);
  });

  it('says before the first amount that the rules are fictional, when they are', async () => {
    toonMet(Promise.resolve(metFictieveRegels(bram)));

    await verwachtMeldingVoorBedragen();
    await expectNoAxeViolations(document.body);
  });

  it('shows no such notice with the current rules', async () => {
    toonMet(Promise.resolve(bram));
    await waitFor(() => expect(screen.queryByText('Gegevens laden…')).toBeNull());

    expect(geenMelding()).toBe(true);
  });
});
