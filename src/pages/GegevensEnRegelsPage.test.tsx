// @vitest-environment jsdom
// Screen 6b, Gebruikte gegevens en regels (spec, "6b. Gebruikte gegevens en regels", "The trace"
// and "Shared states"), from the contract's examples of GET /prognoses/2026, section `spoor`. The
// trace's id, year, status, rule version, parameter set, inputs, rule outcomes, legal bases,
// parameter values and their sources are the API's; the page presents them.
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { Probleem, Prognose } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { geenMelding, metFictieveRegels, verwachtMeldingVoorBedragen } from '../test/regelversie';
import { mislukteGegevens, renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import { GegevensEnRegelsPage } from './GegevensEnRegelsPage';

const voorbeelden = contractExamples('getPrognose', 200);
const bram = Prognose.parse(voorbeelden.bram);
const lhOntbreekt = Prognose.parse(voorbeelden['lh-ontbreekt']);

const H1 = 'Gebruikte gegevens en regels';
const STAP = 'Stap 6 van 8: Uitleg berekening';
const INTRO =
  'Hier ziet u precies welke gegevens en regels we hebben gebruikt. Met dezelfde gegevens en regels komt er altijd hetzelfde uit.';
const GEGEVENS = 'Gebruikte gegevens';
const REGELS = 'Toegepaste regels';
const PARAMETERS = 'Gebruikte bedragen en percentages';
const NIET_BEVESTIGD = '2026.2 — nog niet bevestigd door de Belastingdienst';
const BOX1 = 'Belastingdienst, Box 1';
const BOX1_URL =
  'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/boxen_en_tarieven/box_1/box_1';
const FO = 'Integraal functioneel ontwerp MVP PersoonlijkeAssistent v0.2';
// The external link's marker, for screen readers (src/components/ExterneLink.tsx).
const EXTERN = '(externe website)';

const toon = (prognose: unknown) =>
  renderPagina({
    patroon: '/uitleg/gegevens-en-regels',
    pad: '/uitleg/gegevens-en-regels',
    data: { prognose },
    element: <GegevensEnRegelsPage />,
  });

const gewoon = (tekst: string | null | undefined) => (tekst ?? '').replace(/\s+/g, ' ').trim();
const main = () => screen.getByRole('main');
const tabel = (naam: string) => screen.getByRole('table', { name: naam });

/** Every body row of a table, as the text of its header and its cells. */
const rijen = (naam: string) =>
  within(tabel(naam))
    .getAllByRole('row')
    .slice(1)
    .map((rij) => [
      gewoon(within(rij).getByRole('rowheader').textContent),
      ...within(rij)
        .getAllByRole('cell')
        .map((cel) => gewoon(cel.textContent)),
    ]);

const kolommen = (naam: string) =>
  within(tabel(naam))
    .getAllByRole('columnheader')
    .map((kop) => kop.textContent);

/** The data list's rows, as label and value. */
const berekening = () => {
  const kaart = screen.getByRole('region', { name: 'Berekening' });
  return Array.from(kaart.querySelectorAll('dt')).map((dt) => [
    dt.textContent,
    gewoon(dt.nextElementSibling?.textContent),
  ]);
};

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GegevensEnRegelsPage', () => {
  it('shows step 6 above the H1, back to screen 6, and no next step', async () => {
    toon(Promise.resolve(bram));

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/uitleg');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText(INTRO)).toBeInTheDocument();
    await screen.findByRole('table', { name: GEGEVENS });
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
  });

  it('shows the calculation as a data list, as the spec', async () => {
    toon(Promise.resolve(bram));
    await screen.findByRole('region', { name: 'Berekening' });

    expect(berekening()).toEqual([
      ['Kenmerk', 'pa-2026-473f262f'],
      ['Belastingjaar', '2026'],
      ['Status', 'INDICATIEF'],
      ['Rekenregels', 'Versie 2026.2 (pa_prognose_2026)'],
      ['Parameters', NIET_BEVESTIGD],
    ]);
    await expectNoAxeViolations(document.body);
  });

  it('links to the versions of the rules, and leaves out the number Operaton gave', async () => {
    toon(Promise.resolve(bram));

    const link = await screen.findByRole('link', { name: 'Versies van de rekenregels' });

    expect(link).toHaveAttribute('href', '/uitleg/regelversies');
    expect(main().textContent).not.toContain('versie 1');
  });

  it('shows the inputs with value, source, peildatum and kind', async () => {
    toon(Promise.resolve(bram));
    await screen.findByRole('table', { name: GEGEVENS });

    expect(kolommen(GEGEVENS)).toEqual(['Gegeven', 'Waarde', 'Bron', 'Peildatum', 'Soort']);
    const alle = rijen(GEGEVENS);
    expect(alle).toHaveLength(bram.spoor.invoer.length);
    expect(alle).toContainEqual([
      'Geboortedatum',
      '12 mei 1958',
      'BRP',
      '31 augustus 2026',
      'Brongegeven',
    ]);
    expect(alle).toContainEqual([
      'Fiscale partnerstatus',
      'Ja',
      'Belastingdienst',
      '31 augustus 2026',
      'Brongegeven',
    ]);
    // An input per income source names the source; an amount is written in euros.
    expect(alle).toContainEqual([
      'Ingehouden bijdrage Zvw (AOW — SVB)',
      '€ 402,55',
      'UWV Polisadministratie',
      '31 augustus 2026',
      'Brongegeven',
    ]);
    // An empty end date is an open-ended relation, in the API's words (owner, Task 30a I1).
    expect(alle).toContainEqual([
      'Einddatum inkomstenbron (AOW — SVB)',
      'Geen einddatum',
      'UWV Polisadministratie',
      '31 augustus 2026',
      'Brongegeven',
    ]);
    // What the citizen gave has no source of its own.
    expect(alle).toContainEqual([
      'Bruto inkomen gerealiseerd (Lijfrente — Verzekeraar Zekerheid)',
      '€ 3.350',
      '',
      '31 augustus 2026',
      'Door u opgegeven',
    ]);
    expect(alle).toContainEqual(['Belastingjaar', '2026', 'PA', '31 augustus 2026', 'Brongegeven']);
    // No column of this table holds only amounts: nothing right-aligned.
    for (const cel of within(tabel(GEGEVENS)).getAllByRole('cell')) {
      expect(cel.className).not.toMatch(/getal/);
    }
    await expectNoAxeViolations(document.body);
  });

  // Task 30a, contract 1.3.0: each value by the API's unit, or in the API's words for a code.
  it('writes each input by its unit or in words, and shows no raw code', async () => {
    toon(Promise.resolve(bram));
    await screen.findByRole('table', { name: GEGEVENS });

    const waarde = (omschrijving: string) =>
      rijen(GEGEVENS).find(([kop]) => kop === omschrijving)?.[1];
    // An amount, a date, a year, a country, a yes/no.
    expect(waarde('Bruto inkomen gerealiseerd (Pensioen — Metabo BV)')).toBe('€ 13.850');
    expect(waarde('Ingehouden loonheffing (Pensioen — Metabo BV)')).toBe('€ 0');
    expect(waarde('AOW-status')).toBe('12 mei 2025');
    expect(waarde('Peildatum')).toBe('31 augustus 2026');
    expect(waarde('Belastingjaar')).toBe('2026');
    expect(waarde('Fiscale woonstatus')).toBe('Nederland');
    expect(waarde('Alleenstaande ouderenkorting')).toBe('Nee');
    // Codes in the API's words.
    expect(waarde('Type inkomstenbron (Pensioen — Metabo BV)')).toBe('Pensioen');
    expect(waarde('Status loonheffingskorting (Pensioen — Metabo BV)')).toBe('Ja');
    expect(waarde('Status loonheffingskorting (Lijfrente — Verzekeraar Zekerheid)')).toBe('Nee');
    expect(waarde('Inhoudingsplichtige (Pensioen — Metabo BV)')).toBe('Metabo BV');
    // No instance chosen is not "not known" (review M1).
    expect(waarde('Instantie met loonheffingskorting in scenario B')).toBe('Niet gekozen');
    // No end date is no unknown value (owner, Task 30a I1): no D08 row reads Niet bekend.
    const einddata = rijen(GEGEVENS).filter(([kop]) => kop?.startsWith('Einddatum inkomstenbron'));
    expect(einddata.map(([, tekst]) => tekst)).toEqual(Array(4).fill('Geen einddatum'));
    // What is really missing still reads Niet bekend: the lijfrente's expected withholding.
    expect(
      waarde('Verwachte loonheffing rest van het jaar (Lijfrente — Verzekeraar Zekerheid)')
    ).toBe('Niet bekend');

    // A bare number, also one with a decimal comma as the page once wrote amounts, is raw.
    const RAUW = /^(JA|NEE|ONBEKEND|PENSIOEN|LIJFRENTE|NL|P\d+|b-[0-9a-z]{4}|\d+([.,]\d+)?)$/;
    // Only the year is a bare number; every other number is an amount in euros.
    for (const [kop, tekst] of rijen(GEGEVENS)) {
      if (kop !== 'Belastingjaar') expect(tekst, kop).not.toMatch(RAUW);
    }
    await expectNoAxeViolations(document.body);
  });

  it('shows every rule with what it does, its outcome and its legal basis', async () => {
    toon(Promise.resolve(bram));
    await screen.findByRole('table', { name: REGELS });

    expect(kolommen(REGELS)).toEqual([
      'Regel',
      'Wat de regel doet',
      'Uitkomst',
      'Wettelijke grondslag',
    ]);
    const alle = rijen(REGELS);
    expect(alle.map(([regel]) => regel)).toEqual(
      ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map((n) => `F${n}`)
    );
    expect(alle[5]).toEqual([
      'F06',
      'Berekenen algemene heffingskorting (AHK)',
      'Algemene heffingskorting € 748,82',
      'Wet IB 2001, art. 8.10',
    ]);
    await expectNoAxeViolations(document.body);
  });

  it('shows the parameters with value, sources as links, and status', async () => {
    toon(Promise.resolve(bram));
    await screen.findByRole('table', { name: PARAMETERS });

    expect(kolommen(PARAMETERS)).toEqual(['Parameter', 'Waarde', 'Bron', 'Status']);
    const alle = rijen(PARAMETERS);
    expect(alle).toHaveLength(bram.spoor.parameterset.waarden.length);
    expect(alle[0]).toEqual([
      'Grens eerste schijf, geboren in of na 1946',
      '€ 38.883',
      `${FO}${BOX1} ${EXTERN}`,
      'Uit het ontwerp',
    ]);
    expect(alle.find(([naam]) => naam === 'Tarief eerste schijf, AOW-leeftijd')?.[1]).toBe(
      '17,85%'
    );
    expect(alle.find(([naam]) => naam === 'Grens tweede schijf')?.[3]).toBe('Te bevestigen');

    // A source with a web address is a link named by its title and marked as external (Task 30
    // review M4, done in Task 32, as screen 8's links); one without is plain text.
    const eerste = within(tabel(PARAMETERS)).getAllByRole('row')[1] as HTMLElement;
    const link = within(eerste).getByRole('link', { name: `${BOX1}\u00a0${EXTERN}` });
    expect(link).toHaveAttribute('href', BOX1_URL);
    expect(link).not.toHaveAttribute('target');
    expect(within(eerste).queryByRole('link', { name: FO })).toBeNull();
    // Each source on a line of its own, in the API's order.
    const bronnen = within(eerste).getAllByRole('listitem');
    expect(bronnen.map((bron) => gewoon(bron.textContent))).toEqual([FO, `${BOX1} ${EXTERN}`]);

    // Only the value column is right-aligned.
    const cellen = within(eerste).getAllByRole('cell');
    expect(cellen.map((cel) => /getal/.test(cel.className))).toEqual([true, false, false]);
    await expectNoAxeViolations(document.body);
  });

  it('under NIET_BEREKENBAAR shows the trace without calculated amounts', async () => {
    toon(Promise.resolve(lhOntbreekt));
    await screen.findByRole('table', { name: REGELS });

    expect(berekening()).toContainEqual(['Status', 'NIET BEREKENBAAR']);
    // The API leaves out the rules that produce amounts (F04 to F10).
    expect(rijen(REGELS).map(([regel]) => regel)).toEqual(['F01', 'F02', 'F03', 'F11', 'F12']);
    expect(tabel(REGELS).textContent).not.toContain('€');
    // The inputs are what the sources delivered, not calculated amounts: written in euros
    // (Task 30 review, note for Task 30a).
    expect(rijen(GEGEVENS)).toContainEqual([
      'Bruto inkomen gerealiseerd (Pensioen — Metabo BV)',
      '€ 13.850',
      'UWV Polisadministratie',
      '31 augustus 2026',
      'Brongegeven',
    ]);
    // The input the source did not deliver reads Niet bekend, never € 0.
    expect(rijen(GEGEVENS)).toContainEqual([
      'Ingehouden loonheffing (Pensioen — Metabo BV)',
      'Niet bekend',
      'UWV Polisadministratie',
      '31 augustus 2026',
      'Brongegeven',
    ]);
    // The parameter set is the same: its amounts are parameters, not outcomes.
    expect(rijen(PARAMETERS)).toHaveLength(lhOntbreekt.spoor.parameterset.waarden.length);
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
    expect(screen.queryByRole('table')).toBeNull();
    await expectNoAxeViolations(document.body);

    await act(async () => {
      gegevens.resolve(bram);
      await gegevens.promise;
    });
    expect(await screen.findByRole('table', { name: GEGEVENS })).toBeInTheDocument();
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
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/uitleg');
    expect(screen.queryByRole('table')).toBeNull();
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
