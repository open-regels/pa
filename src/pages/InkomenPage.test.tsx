// @vitest-environment jsdom
// Screen 4, Uw verwachte inkomen (spec, "4. Uw verwachte inkomen", "Shared states" and "Statuses
// and their effect"), from the contract's examples of GET /prognoses/2026 (section `inkomen`).
// Every amount, the meters' value and max, the status and whether a total exists are the API's;
// the page presents them and adds nothing up.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { Probleem, Prognose } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { geenMelding, metFictieveRegels, verwachtMeldingVoorBedragen } from '../test/regelversie';
import { mislukteGegevens, renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import { InkomenPage } from './InkomenPage';

const voorbeelden = contractExamples('getPrognose', 200);
const bram = Prognose.parse(voorbeelden.bram);
const lhkOnbekend = Prognose.parse(voorbeelden['lhk-onbekend']);
const lhOntbreekt = Prognose.parse(voorbeelden['lh-ontbreekt']);
// The contract has no BEREKEND example (every baseline scenario is INDICATIEF or
// NIET_BEREKENBAAR, parameter set 2026.2 is unconfirmed): Bram's forecast with the status
// BEREKEND and no reasons. Screen 4 shows BEREKEND as INDICATIEF.
const berekend: Prognose = {
  ...bram,
  status: { code: 'BEREKEND', redenen: [], ontbrekend: [] },
};

const H1 = 'Uw verwachte inkomen';
const STAP = 'Stap 4 van 8: Jaarprognose';
const VERWACHT = 'Verwacht bruto inkomen heel 2026';
const AL_ONTVANGEN = 'Al ontvangen (tot en met 31 augustus 2026)';
const NOG_VERWACHT = 'Nog verwacht';
const VERZAMELINKOMEN = (bedrag: string) =>
  `Uw verzamelinkomen over 2026 is naar verwachting ${bedrag}. Daarover berekenen we de heffingskortingen.`;
const VERZAMELINKOMEN_UITLEG =
  'Uw verzamelinkomen is niet altijd gelijk aan uw bruto inkomen. Aftrekposten en inkomen uit sparen en beleggen tellen ook mee.';
const INFO =
  'Deze prognose hangt af van de peildatum, hoe actueel de bronnen zijn en wat er nog verandert in 2026.';
const VERDER = 'Naar uw belastingprognose';
const ONTBREEKT = 'Metabo BV heeft niet doorgegeven hoeveel loonheffing is ingehouden.';

const toon = (prognose: unknown) =>
  renderPagina({
    patroon: '/inkomen',
    pad: '/inkomen',
    data: { prognose },
    element: <InkomenPage />,
  });

// The text of each cell of a table row, with Intl's no-break spaces as ordinary ones.
const cellen = (rij: HTMLElement) =>
  within(rij)
    .getAllByRole('cell')
    .map((cel) => cel.textContent?.replace(/\s/g, ' '));

const tabel = () => screen.getByRole('table', { name: 'Inkomen per bron' });
const waarschuwing = () => document.querySelector('.utrecht-alert--warning');

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InkomenPage', () => {
  it('shows the step above the H1, describing it', async () => {
    toon(Promise.resolve(bram));

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute(
      'href',
      '/loonheffingskorting'
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it("shows the API's expected gross income for 2026, large", async () => {
    toon(Promise.resolve(bram));

    expect(await screen.findByText(VERWACHT)).toBeInTheDocument();
    expect(screen.getByText('€ 55.000', { selector: 'p' })).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it("shows received and still expected as meters with the API's value and max, amounts in text", async () => {
    toon(Promise.resolve(bram));

    const ontvangen = await screen.findByLabelText(AL_ONTVANGEN);
    expect(ontvangen.tagName).toBe('METER');
    expect(ontvangen).toHaveAttribute('value', '38000');
    expect(ontvangen).toHaveAttribute('max', '55000');
    const verwacht = screen.getByLabelText(NOG_VERWACHT);
    expect(verwacht.tagName).toBe('METER');
    expect(verwacht).toHaveAttribute('value', '17000');
    expect(verwacht).toHaveAttribute('max', '55000');
    expect(screen.getByText('€ 38.000', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('€ 17.000', { selector: 'span' })).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('shows the income per source in a table with a total row', async () => {
    toon(Promise.resolve(bram));
    await screen.findByRole('table', { name: 'Inkomen per bron' });

    expect(
      within(tabel())
        .getAllByRole('columnheader')
        .map((th) => th.textContent)
    ).toEqual(['Bron', 'Al ontvangen', 'Nog verwacht', 'Heel 2026']);
    const rijen = [
      ['AOW — SVB', ['€ 8.300', '€ 3.700', '€ 12.000']],
      ['Pensioen — Metabo BV', ['€ 13.850', '€ 6.150', '€ 20.000']],
      ['Pensioen — Recycle Steel BV', ['€ 12.500', '€ 5.500', '€ 18.000']],
      ['Lijfrente — Verzekeraar Zekerheid', ['€ 3.350', '€ 1.650', '€ 5.000']],
    ] as const;
    const body = tabel().querySelector('tbody')!;
    expect(
      within(body)
        .getAllByRole('rowheader')
        .map((th) => th.textContent)
    ).toEqual(rijen.map(([naam]) => naam));
    for (const [naam, bedragen] of rijen) {
      const rij = within(tabel()).getByRole('rowheader', { name: naam }).closest('tr')!;
      expect(cellen(rij)).toEqual(bedragen);
    }
    const totaal = tabel().querySelector('tfoot tr') as HTMLElement;
    expect(within(totaal).getByRole('rowheader')).toHaveTextContent('Totaal');
    expect(cellen(totaal)).toEqual(['€ 38.000', '€ 17.000', '€ 55.000']);
    // Amounts right-aligned, the source column not.
    for (const cel of within(tabel()).getAllByRole('cell')) expect(cel.className).toMatch(/getal/);
    expect(within(tabel()).getAllByRole('rowheader')[0]?.className ?? '').not.toMatch(/getal/);
    await expectNoAxeViolations(document.body);
  });

  it("shows the API's verzamelinkomen and explains it behind an info button", async () => {
    const gebruiker = userEvent.setup();
    toon(Promise.resolve(bram));

    expect(await screen.findByText(VERZAMELINKOMEN('€ 55.000'))).toBeInTheDocument();
    const knop = screen.getByRole('button', { name: 'Wat is het verzamelinkomen?' });
    expect(knop).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(VERZAMELINKOMEN_UITLEG)).not.toBeVisible();
    await expectNoAxeViolations(document.body);

    await gebruiker.click(knop);
    expect(knop).toHaveAttribute('aria-expanded', 'true');
    const uitleg = screen.getByText(VERZAMELINKOMEN_UITLEG);
    expect(uitleg).toBeVisible();
    expect(document.getElementById(knop.getAttribute('aria-controls')!)).toContainElement(uitleg);
    await expectNoAxeViolations(document.body);

    await gebruiker.click(knop);
    expect(knop).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(VERZAMELINKOMEN_UITLEG)).not.toBeVisible();
  });

  it('shows the info box and no warning', async () => {
    toon(Promise.resolve(bram));

    const info = await screen.findByText(INFO);
    expect(document.querySelector('.utrecht-alert--info')).toContainElement(info);
    expect(waarschuwing()).toBeNull();
  });

  it('shows the same under BEREKEND', async () => {
    toon(Promise.resolve(berekend));

    expect(await screen.findByLabelText(AL_ONTVANGEN)).toHaveAttribute('value', '38000');
    expect(screen.getByText('€ 55.000', { selector: 'p' })).toBeInTheDocument();
    expect(tabel().querySelector('tfoot')).not.toBeNull();
    expect(screen.getByText(VERZAMELINKOMEN('€ 55.000'))).toBeInTheDocument();
    expect(waarschuwing()).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it("shows another scenario's amounts as the API sends them", async () => {
    toon(Promise.resolve(lhkOnbekend));

    expect(await screen.findByText('€ 50.000', { selector: 'p' })).toBeInTheDocument();
    const ontvangen = screen.getByLabelText(AL_ONTVANGEN);
    expect(ontvangen).toHaveAttribute('value', String(lhkOnbekend.inkomen.alOntvangen));
    expect(ontvangen).toHaveAttribute('max', String(lhkOnbekend.inkomen.totaalBruto));
    expect(screen.getByText(VERZAMELINKOMEN('€ 50.000'))).toBeInTheDocument();
  });

  it('under NIET_BEREKENBAAR shows no total and no verzamelinkomen, the sources and the warning', async () => {
    toon(Promise.resolve(lhOntbreekt));

    const tekst = await screen.findByText(ONTBREEKT);
    expect(waarschuwing()).toContainElement(tekst);
    // A heading, so heading navigation reaches the missing items (owner, Task 34): H1, then H2.
    const kop = screen.getByRole('heading', { level: 2, name: 'Wat ontbreekt er?' });
    expect(waarschuwing()).toContainElement(kop);
    expect(screen.getAllByRole('heading').map((k) => k.tagName)).toEqual(['H1', 'H2']);
    expect(screen.queryByText(VERWACHT)).toBeNull();
    expect(document.querySelector('meter')).toBeNull();
    expect(screen.queryByText(/verzamelinkomen/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Wat is het verzamelinkomen?' })).toBeNull();
    // The table shows what the sources delivered, without a total row.
    const body = tabel().querySelector('tbody')!;
    expect(
      within(body)
        .getAllByRole('rowheader')
        .map((th) => th.textContent)
    ).toEqual(['AOW — SVB', 'Pensioen — Metabo BV', 'Pensioen — Recycle Steel BV']);
    const metabo = within(tabel()).getByRole('rowheader', { name: 'Pensioen — Metabo BV' });
    expect(cellen(metabo.closest('tr')!)).toEqual(['€ 13.850', '€ 6.150', '€ 20.000']);
    expect(tabel().querySelector('tfoot')).toBeNull();
    expect(screen.getByText(INFO)).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('writes Niet bekend for an amount a source did not deliver, never 0', async () => {
    const zonderBedrag: Prognose = {
      ...lhOntbreekt,
      inkomen: {
        ...lhOntbreekt.inkomen,
        perBron: lhOntbreekt.inkomen.perBron.map((bron) =>
          bron.bronId === 'b-7m2x' ? { bronId: bron.bronId, naam: bron.naam } : bron
        ),
      },
    };
    toon(Promise.resolve(zonderBedrag));

    const metabo = await screen.findByRole('rowheader', { name: 'Pensioen — Metabo BV' });
    expect(cellen(metabo.closest('tr')!)).toEqual(['Niet bekend', 'Niet bekend', 'Niet bekend']);
    expect(screen.queryByText('€ 0')).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('offers Naar uw belastingprognose, and Volgende stap to the same address', async () => {
    toon(Promise.resolve(bram));

    const knop = await screen.findByRole('link', { name: VERDER });
    expect(knop).toHaveAttribute('href', '/prognose');
    const volgende = await screen.findByRole('link', { name: 'Volgende stap' });
    expect(volgende).toHaveAttribute('href', knop.getAttribute('href'));
    await expectNoAxeViolations(document.body);
  });

  // The spec names no other way on under NIET_BEREKENBAAR, and screen 5 has its own state for it.
  it('keeps Naar uw belastingprognose and Volgende stap under NIET_BEREKENBAAR', async () => {
    toon(Promise.resolve(lhOntbreekt));

    expect(await screen.findByRole('link', { name: VERDER })).toHaveAttribute('href', '/prognose');
    expect(await screen.findByRole('link', { name: 'Volgende stap' })).toHaveAttribute(
      'href',
      '/prognose'
    );
  });

  it('shows the H1 at once and the data loading', async () => {
    const gegevens = wachtendeGegevens<Prognose>();
    toon(gegevens.promise);

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    expect(kop).toHaveAccessibleDescription(STAP);
    const laden = screen.getByRole('status');
    expect(laden).toHaveTextContent('Gegevens laden…');
    expect(laden).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('link', { name: VERDER })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    await expectNoAxeViolations(document.body);

    await act(async () => {
      gegevens.resolve(bram);
      await gegevens.promise;
    });
    expect(await screen.findByRole('table', { name: 'Inkomen per bron' })).toBeInTheDocument();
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
    expect(screen.queryByRole('link', { name: VERDER })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    expect(screen.queryByText(/€/)).toBeNull();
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
