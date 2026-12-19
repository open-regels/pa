// @vitest-environment jsdom
// Screen 5, Uw belastingprognose (spec, "5. Uw belastingprognose", "Shared states" and "Statuses
// and their effect"), from the contract's examples of GET /prognoses/2026. The heading follows the
// API's `saldo.soort`; the amount, every breakdown row with its label, amount and sign, the status,
// its reasons and missing items, the F11 text and the actions are the API's. The page presents
// them and adds, rounds or signs nothing itself.
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { Probleem, Prognose } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { geenMelding, metFictieveRegels, verwachtMeldingVoorBedragen } from '../test/regelversie';
import { mislukteGegevens, renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import { PrognosePage } from './PrognosePage';

const voorbeelden = contractExamples('getPrognose', 200);
const bram = Prognose.parse(voorbeelden.bram);
const aanslagOnbekend = Prognose.parse(voorbeelden['voorlopige-aanslag-onbekend']);
const lhkOnbekend = Prognose.parse(voorbeelden['lhk-onbekend']);
const lhOntbreekt = Prognose.parse(voorbeelden['lh-ontbreekt']);
const forecast = bram.prognose!;

// The contract has no BEREKEND example (parameter set 2026.2 is unconfirmed, so every baseline
// scenario is INDICATIEF or NIET_BEREKENBAAR): Bram's forecast with the status BEREKEND.
const berekend: Prognose = { ...bram, status: { code: 'BEREKEND', redenen: [], ontbrekend: [] } };

// A balance to get back and a balance of nothing, as the decision gives them (plan, Task 18:
// the SALDO row signed, `saldo` as `soort` and a non-negative amount). Only the balance changes:
// the page adds nothing up, so the other rows need not match.
const metSaldo = (soort: 'TERUGKRIJGEN' | 'NIHIL', bedrag: number, rij: number): Prognose => ({
  ...bram,
  prognose: {
    ...forecast,
    saldo: { soort, bedrag },
    opbouw: forecast.opbouw.map((regel) =>
      regel.code === 'SALDO' ? { ...regel, bedrag: rij } : regel
    ),
  },
});
const terugkrijgen = metSaldo('TERUGKRIJGEN', 250.5, -250.5);
const nihil = metSaldo('NIHIL', 0, 0);

// lhk-een (spec, "Mock data"): no multiple-LHK signal. The contract has no lhk-een forecast
// example; Bram's forecast with the signal off.
const zonderSignaal: Prognose = {
  ...bram,
  prognose: { ...forecast, signaal: { meervoudigeLoonheffingskorting: false } },
};

const H1 = 'Uw belastingprognose';
const STAP = 'Stap 5 van 8: Belastingprognose';
const BIJBETALEN = 'Geschat te betalen bij de jaarafrekening';
const TERUGKRIJGEN = 'Geschat terug te krijgen bij de jaarafrekening';
const NIHIL = 'U hoeft naar verwachting niets bij te betalen';
const BEREKEND_TEKST = 'Berekend: we hebben genoeg gegevens en gecontroleerde regels.';
const INDICATIEF_TEKST = 'Indicatief: een schatting met onzekerheid.';
const WAAROM = 'Waarom is dit een schatting?';
const PARAMETERS = 'De bedragen en percentages voor 2026 moet de Belastingdienst nog bevestigen.';
const BURGEROPGAVE =
  'U hebt de lijfrente zelf opgegeven. Die gegevens komen niet van de uitvoerder.';
const CAPTION = 'Opbouw van het verwachte saldo';
const SIGNAAL_3 =
  'De loonheffingskorting staat bij 3 instanties aan. Daardoor is er dit jaar te weinig ingehouden.';
const BEKIJK = 'Bekijk berekening';
const VERGELIJK = 'Vergelijk wat u kunt doen';
const NIET_BEREKENEN = 'We kunnen uw belasting nu niet berekenen';
const ONTBREEKT = 'Metabo BV heeft niet doorgegeven hoeveel loonheffing is ingehouden.';
const ACTIE =
  'Vraag Metabo BV om een uitkeringsspecificatie. Daar staat op hoeveel loonheffing is ingehouden. Bereken daarna opnieuw.';
const LATER_TEKST =
  'Nieuwe brongegevens kunnen uw prognose veranderen. Kom terug als u een nieuwe uitkeringsspecificatie krijgt.';
const NAAR_VOLGENDE = 'Naar uw volgende stap';

const toon = (prognose: unknown) =>
  renderPagina({
    patroon: '/prognose',
    pad: '/prognose',
    data: { prognose },
    element: <PrognosePage />,
  });

// Text with Intl's no-break spaces as ordinary ones.
const gewoon = (tekst: string | null | undefined) => (tekst ?? '').replace(/\s/g, ' ');
const tabel = () => screen.getByRole('table', { name: CAPTION });
const info = () => document.querySelector('.utrecht-alert--info');
const waarschuwing = () => document.querySelector('.utrecht-alert--warning');
const main = () => screen.getByRole('main');

/** Every row of the breakdown, body and footer, as its header and its amount. */
const rijen = () =>
  within(tabel())
    .getAllByRole('row')
    .slice(1)
    .map((rij) => [
      within(rij).getByRole('rowheader').textContent,
      gewoon(within(rij).getByRole('cell').textContent),
    ]);

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PrognosePage', () => {
  it('shows the step above the H1, describing it', async () => {
    toon(Promise.resolve(bram));

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/inkomen');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it("shows Bram's balance to pay, large, with the INDICATIEF label and its text", async () => {
    toon(Promise.resolve(bram));

    const kop = await screen.findByRole('heading', { level: 2, name: BIJBETALEN });
    const kaart = kop.closest('section')!;
    expect(
      within(kaart).getByText('€ 10.635,49', { normalizer: gewoon, selector: 'p' })
    ).toBeInTheDocument();
    expect(within(kaart).getByText('INDICATIEF')).toBeInTheDocument();
    expect(within(kaart).getByText(INDICATIEF_TEKST)).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it("under INDICATIEF explains why it is an estimate, with the API's reasons", async () => {
    toon(Promise.resolve(bram));

    const kop = await screen.findByText(WAAROM);
    expect(info()).toContainElement(kop);
    const punten = within(info() as HTMLElement)
      .getAllByRole('listitem')
      .map((punt) => punt.textContent);
    expect(punten).toEqual([PARAMETERS, BURGEROPGAVE]);
    await expectNoAxeViolations(document.body);
  });

  it('shows the breakdown in a table with its caption, the six rows as the spec', async () => {
    toon(Promise.resolve(bram));
    await screen.findByRole('table', { name: CAPTION });

    expect(rijen()).toEqual([
      ['Verwachte belasting en premies', '€ 12.994,16'],
      ['Heffingskortingen', '− € 1.466,12'],
      ['Verwachte bijdrage Zvw', '€ 2.667,50'],
      ['Ingehouden loonheffing en Zvw', '− € 3.560,05'],
      ['Voorlopige aanslag betaald', '€ 0,00'],
      ['Verwacht saldo', '€ 10.635,49'],
    ]);
    // The column headers are in the table, for screen readers only (owner, Task 29).
    const koppen = within(tabel()).getAllByRole('columnheader');
    expect(koppen.map((th) => th.textContent)).toEqual(['Onderdeel', 'Bedrag']);
    for (const kop of koppen) expect(kop.querySelector('span')?.className).toMatch(/verborgen/);
    // The balance is the table's total row.
    const totaal = tabel().querySelector('tfoot tr') as HTMLElement;
    expect(within(totaal).getByRole('rowheader')).toHaveTextContent('Verwacht saldo');
    // Amounts right-aligned, the row headers not.
    for (const cel of within(tabel()).getAllByRole('cell')) expect(cel.className).toMatch(/getal/);
    expect(within(tabel()).getAllByRole('rowheader')[0]?.className ?? '').not.toMatch(/getal/);
    expect(gewoon(tabel().textContent)).not.toContain('− € 0,00');
    await expectNoAxeViolations(document.body);
  });

  it('shows the F11 text as a warning', async () => {
    toon(Promise.resolve(bram));

    const signaal = await screen.findByText(SIGNAAL_3);
    expect(waarschuwing()).toContainElement(signaal);
    await expectNoAxeViolations(document.body);
  });

  it("shows the API's addition to the signal and every reason (lhk-onbekend)", async () => {
    toon(Promise.resolve(lhkOnbekend));

    const signaal = await screen.findByText(lhkOnbekend.prognose!.signaal.tekst!);
    expect(waarschuwing()).toContainElement(signaal);
    expect(waarschuwing()).toHaveTextContent(lhkOnbekend.prognose!.signaal.aanvulling!);
    expect(
      screen.getByText('€ 8.740,29', { normalizer: gewoon, selector: 'p' })
    ).toBeInTheDocument();
    const punten = within(info() as HTMLElement)
      .getAllByRole('listitem')
      .map((punt) => punt.textContent);
    expect(punten).toEqual(lhkOnbekend.status.redenen.map((reden) => reden.tekst));
    await expectNoAxeViolations(document.body);
  });

  it('shows no signal when the decision gives none', async () => {
    toon(Promise.resolve(zonderSignaal));

    await screen.findByRole('table', { name: CAPTION });
    expect(screen.queryByText(SIGNAAL_3)).toBeNull();
    expect(waarschuwing()).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('offers Bekijk berekening and Vergelijk wat u kunt doen; Volgende stap as the first', async () => {
    toon(Promise.resolve(bram));

    const bekijk = await screen.findByRole('link', { name: BEKIJK });
    expect(bekijk).toHaveAttribute('href', '/uitleg');
    expect(screen.getByRole('link', { name: VERGELIJK })).toHaveAttribute('href', '/scenarios');
    const volgende = await screen.findByRole('link', { name: 'Volgende stap' });
    expect(volgende).toHaveAttribute('href', bekijk.getAttribute('href'));
    expect(screen.queryByRole('link', { name: NAAR_VOLGENDE })).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('under BEREKEND shows the label and its text, and no reasons box', async () => {
    toon(Promise.resolve(berekend));

    const kop = await screen.findByRole('heading', { level: 2, name: BIJBETALEN });
    const kaart = kop.closest('section')!;
    expect(within(kaart).getByText('BEREKEND')).toBeInTheDocument();
    expect(within(kaart).getByText(BEREKEND_TEKST)).toBeInTheDocument();
    expect(screen.queryByText(INDICATIEF_TEKST)).toBeNull();
    expect(screen.queryByText(WAAROM)).toBeNull();
    expect(info()).toBeNull();
    expect(screen.getByRole('table', { name: CAPTION })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Volgende stap' })).toHaveAttribute(
      'href',
      '/uitleg'
    );
    await expectNoAxeViolations(document.body);
  });

  it('heads a refund as one to get back, with the amount as the API sends it', async () => {
    toon(Promise.resolve(terugkrijgen));

    const kop = await screen.findByRole('heading', { level: 2, name: TERUGKRIJGEN });
    const kaart = kop.closest('section')!;
    expect(
      within(kaart).getByText('€ 250,50', { normalizer: gewoon, selector: 'p' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: BIJBETALEN })).toBeNull();
    // The breakdown's balance row keeps the decision's sign.
    expect(rijen().at(-1)).toEqual(['Verwacht saldo', '− € 250,50']);
    await expectNoAxeViolations(document.body);
  });

  it('heads a balance of nothing as nothing to pay', async () => {
    toon(Promise.resolve(nihil));

    const kop = await screen.findByRole('heading', { level: 2, name: NIHIL });
    const kaart = kop.closest('section')!;
    expect(
      within(kaart).getByText('€ 0,00', { normalizer: gewoon, selector: 'p' })
    ).toBeInTheDocument();
    expect(rijen().at(-1)).toEqual(['Verwacht saldo', '€ 0,00']);
    await expectNoAxeViolations(document.body);
  });

  it('writes Niet bekend for an unknown provisional assessment, never 0, and names it (D22)', async () => {
    toon(Promise.resolve(aanslagOnbekend));

    await screen.findByRole('table', { name: CAPTION });
    expect(rijen()[4]).toEqual(['Voorlopige aanslag betaald', 'Niet bekend']);
    const punten = within(info() as HTMLElement)
      .getAllByRole('listitem')
      .map((punt) => punt.textContent);
    expect(punten).toEqual([
      ...aanslagOnbekend.status.redenen.map((reden) => reden.tekst),
      ...aanslagOnbekend.status.ontbrekend.map((reden) => reden.tekst),
    ]);
    await expectNoAxeViolations(document.body);
  });

  it('under NIET_BEREKENBAAR shows no amount, what is missing and what to do', async () => {
    toon(Promise.resolve(lhOntbreekt));

    const kop = await screen.findByRole('heading', { level: 2, name: NIET_BEREKENEN });
    const kaart = kop.closest('section')!;
    expect(within(kaart).getByText('NIET BEREKENBAAR')).toBeInTheDocument();
    const ontbreekt = screen.getByText(ONTBREEKT);
    expect(waarschuwing()).toContainElement(ontbreekt);
    // A heading, as its sibling Wat kunt u doen? (owner, Task 34); no level is skipped.
    expect(waarschuwing()).toContainElement(
      screen.getByRole('heading', { level: 2, name: 'Wat ontbreekt er?' })
    );
    expect(screen.getAllByRole('heading').map((k) => k.tagName)).toEqual([
      'H1',
      'H2',
      'H2',
      'H2',
      'H3',
      'H3',
    ]);
    // Every action the API sends, each with its title, under the page's heading (owner, Task 29).
    const doen = screen.getByRole('region', { name: 'Wat kunt u doen?' });
    expect(within(doen).getByRole('heading', { level: 2, name: 'Wat kunt u doen?' })).toBeVisible();
    expect(
      within(doen)
        .getAllByRole('heading', { level: 3 })
        .map((kop) => kop.textContent)
    ).toEqual(['Vraag de ontbrekende gegevens op', 'Bereken later opnieuw']);
    const vraag = within(doen).getByRole('region', { name: 'Vraag de ontbrekende gegevens op' });
    expect(within(vraag).getByText(ACTIE)).toBeVisible();
    const later = within(doen).getByRole('region', { name: 'Bereken later opnieuw' });
    expect(within(later).getByText(LATER_TEKST)).toBeVisible();
    expect(main().textContent).not.toContain('€');
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText(WAAROM)).toBeNull();
    expect(screen.queryByText(SIGNAAL_3)).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('under NIET_BEREKENBAAR follows the same route: Bekijk berekening, Vergelijk wat u kunt doen, Volgende stap as the first (owner, one route)', async () => {
    toon(Promise.resolve(lhOntbreekt));

    const bekijk = await screen.findByRole('link', { name: BEKIJK });
    expect(bekijk).toHaveAttribute('href', '/uitleg');
    expect(bekijk.className).toMatch(/primary-action/);
    expect(screen.getByRole('link', { name: VERGELIJK })).toHaveAttribute('href', '/scenarios');
    expect(screen.queryByRole('link', { name: NAAR_VOLGENDE })).toBeNull();
    const volgende = await screen.findByRole('link', { name: 'Volgende stap' });
    expect(volgende).toHaveAttribute('href', '/uitleg');
    // The NIET_BEREKENBAAR card, what is missing and what to do stay.
    expect(screen.getByRole('heading', { level: 2, name: NIET_BEREKENEN })).toBeInTheDocument();
    expect(screen.getByText(ONTBREEKT)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Wat kunt u doen?' })).toBeInTheDocument();
    expect(main().textContent).not.toContain('€');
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
    expect(screen.queryByRole('link', { name: BEKIJK })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    await expectNoAxeViolations(document.body);

    await act(async () => {
      gegevens.resolve(bram);
      await gegevens.promise;
    });
    expect(await screen.findByRole('table', { name: CAPTION })).toBeInTheDocument();
    expect(screen.queryByText('Gegevens laden…')).toBeNull();
  });

  it("shows the API's 503 when the calculation is not available", async () => {
    const probleem = Probleem.parse(contractExample('getPrognose', 503));
    expect(probleem.title).toBe('De berekening is nu niet beschikbaar');
    expect(probleem.burgerActie).toBe('Probeer het over een paar minuten opnieuw.');
    toon(mislukteGegevens(new ApiError(probleem)));

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent(probleem.title);
    expect(screen.getByText(probleem.burgerActie)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: H1 })).toHaveAccessibleDescription(STAP);
    expect(screen.queryByRole('link', { name: BEKIJK })).toBeNull();
    expect(screen.queryByRole('link', { name: NAAR_VOLGENDE })).toBeNull();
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
