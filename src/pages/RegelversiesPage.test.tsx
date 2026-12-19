// @vitest-environment jsdom
// Screen 6c, Versies van de rekenregels (design of 19 December 2026), from the contract's
// examples. The versions, which one is current, what changed, the amounts and the refusals are
// the API's; the page puts two answers next to each other and computes nothing, no difference
// either.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { Probleem, Prognose, Regelversies } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import { type Lees, regelversiesLoader, RegelversiesPage } from './RegelversiesPage';

const PAD = '/uitleg/regelversies';
const H1 = 'Versies van de rekenregels';
const HUIDIG = 'Versie 2026.2 (huidige versie)';
const EERDER = 'Versie 2026.1';
const KNOP = 'Vergelijk met de huidige versie';
const VERGELIJKING = 'Vergelijking met versie 2026.1';
const TABEL = 'Uw prognose met twee versies';
const FICTIEF =
  'Versie 2026.1 is een fictief voorbeeld. Deze regels hebben nooit gegolden. Gebruik deze bedragen niet.';

const versies = Regelversies.parse(contractExample('listRegelversies', 200));
const voorbeelden = contractExamples('getPrognose', 200);
const bram = Prognose.parse(voorbeelden.bram);
const lhOntbreekt = Prognose.parse(voorbeelden['lh-ontbreekt']);

/** The same situation with version 2026.1: no Zvw contribution over the first € 10.000. */
const met2026_1 = (prognose: Prognose): Prognose => ({
  ...prognose,
  ...(prognose.prognose && {
    prognose: {
      ...prognose.prognose,
      opbouw: prognose.prognose.opbouw.map((regel) =>
        regel.code === 'BIJDRAGE_ZVW'
          ? { ...regel, bedrag: 2182.5 }
          : regel.code === 'SALDO'
            ? { ...regel, bedrag: 10150.49 }
            : regel
      ),
    },
  }),
  spoor: {
    ...prognose.spoor,
    regelversie: {
      ...prognose.spoor.regelversie,
      nummer: '2026.1',
      huidig: false,
      fictief: true,
    },
  },
});

const probleem = (status: number, naam?: string) => {
  const alle = contractExamples('getPrognose', status);
  return new ApiError(Probleem.parse(naam ? alle[naam] : Object.values(alle)[0]));
};

const lezer = (anders: Partial<Lees> = {}): Lees => ({
  versies: vi.fn(() => Promise.resolve(versies)),
  prognose: vi.fn((regelversie?: string) =>
    Promise.resolve(regelversie === undefined ? bram : met2026_1(bram))
  ),
  ...anders,
});

const toon = (pad = PAD, lees = lezer()) =>
  renderPagina({
    patroon: PAD,
    pad,
    loader: ({ request }) => regelversiesLoader(request, lees),
    element: <RegelversiesPage />,
  });

const gewoon = (tekst: string | null | undefined) => (tekst ?? '').replace(/\s+/g, ' ').trim();
const kaart = (naam: string) => screen.getByRole('region', { name: naam });
const rijen = () =>
  within(screen.getByRole('table', { name: TABEL }))
    .getAllByRole('row')
    .map((rij) => Array.from(rij.querySelectorAll('th, td')).map((cel) => gewoon(cel.textContent)));

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RegelversiesPage, the versions', () => {
  it('is part of step 6, back to screen 6b, without a next step', async () => {
    toon();

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription('Stap 6 van 8: Uitleg berekening');
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute(
      'href',
      '/uitleg/gegevens-en-regels'
    );
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    expect(
      screen.getByText(
        'We rekenen altijd met de nieuwste regels. Hier ziet u wat uw prognose is met een andere versie.'
      )
    ).toBeInTheDocument();
  });

  it("shows a card per version in the API's order, with its date and what changed", async () => {
    toon();

    await screen.findByRole('region', { name: HUIDIG });
    expect(screen.getAllByRole('heading', { level: 2 }).map((kop) => kop.textContent)).toEqual([
      HUIDIG,
      EERDER,
    ]);
    for (const [naam, versie] of [
      [HUIDIG, versies.versies[0]],
      [EERDER, versies.versies[1]],
    ] as const) {
      expect(within(kaart(naam)).getByText('Gepubliceerd op 19 december 2026')).toBeInTheDocument();
      expect(within(kaart(naam)).getByText(versie?.wijziging ?? 'geen')).toBeInTheDocument();
    }
    expect(within(kaart(EERDER)).getByText('Fictief voorbeeld')).toBeInTheDocument();
    expect(within(kaart(HUIDIG)).queryByText('Fictief voorbeeld')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('offers the comparison for a version that is not current, named by its card', async () => {
    toon();

    const knop = await screen.findByRole('button', { name: KNOP });
    expect(kaart(EERDER)).toContainElement(knop);
    expect(knop).toHaveAccessibleDescription(EERDER);
    expect(screen.getAllByRole('button', { name: KNOP })).toHaveLength(1);
  });

  it('shows the loading state, and the 503 with Probeer opnieuw', async () => {
    const eerste = wachtendeGegevens<Regelversies>();
    const haal = vi
      .fn<Lees['versies']>()
      .mockReturnValueOnce(eerste.promise)
      .mockResolvedValue(versies);
    toon(PAD, lezer({ versies: haal }));

    expect(await screen.findByText('Gegevens laden…')).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
    act(() =>
      eerste.reject(new ApiError(Probleem.parse(contractExample('listRegelversies', 503))))
    );

    expect(await screen.findByText('De berekening is nu niet beschikbaar')).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Probeer opnieuw' }));
    expect(await screen.findByRole('region', { name: HUIDIG })).toBeInTheDocument();
  });
});

describe('RegelversiesPage, the comparison', () => {
  it("puts the two versions' amounts next to each other, after the notice", async () => {
    const lees = lezer();
    toon(`${PAD}?vergelijk=2026.1`, lees);

    await screen.findByRole('table', { name: TABEL });
    const [kop, ...regels] = rijen();
    expect(kop).toEqual(['Onderdeel', 'Versie 2026.2 (nu)', 'Versie 2026.1']);
    expect(regels).toHaveLength(6);
    expect(regels.map(([label]) => label)).toEqual(bram.prognose!.opbouw.map((r) => r.label));
    expect(regels.find(([, nu]) => nu === '€ 2.667,50')?.[2]).toBe('€ 2.182,50');
    expect(regels.at(-1)?.slice(1)).toEqual(['€ 10.635,49', '€ 10.150,49']);
    const vak = kaart(VERGELIJKING);
    expect(gewoon(vak.textContent)).toMatch(new RegExp(`^${VERGELIJKING}${FICTIEF}${TABEL}`));
    expect(lees.prognose).toHaveBeenCalledWith('2026.1');
    expect(document.querySelector('a[href="/volgende-stap"]')).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('names the current version as fictional too, when it is', async () => {
    const fictief: Prognose = {
      ...bram,
      spoor: { ...bram.spoor, regelversie: { ...bram.spoor.regelversie, fictief: true } },
    };
    const prognose = (v?: string) => Promise.resolve(v ? met2026_1(bram) : fictief);
    toon(`${PAD}?vergelijk=2026.1`, lezer({ prognose }));

    await screen.findByRole('table', { name: TABEL });
    const ervoor = gewoon(kaart(VERGELIJKING).textContent).split(TABEL)[0];
    expect(ervoor).toContain('Versie 2026.2 is een fictief voorbeeld.');
    expect(ervoor).toContain('Versie 2026.1 is een fictief voorbeeld.');
    await expectNoAxeViolations(document.body);
  });

  it('reads an unknown provisional assessment as Niet bekend in both columns', async () => {
    const onbekend = Prognose.parse(voorbeelden['voorlopige-aanslag-onbekend']);
    const prognose = (v?: string) => Promise.resolve(v ? met2026_1(onbekend) : onbekend);
    toon(`${PAD}?vergelijk=2026.1`, lezer({ prognose }));

    await screen.findByRole('table', { name: TABEL });
    expect(rijen().filter((rij) => rij[1] === 'Niet bekend')).toEqual([
      [expect.any(String), 'Niet bekend', 'Niet bekend'],
    ]);
  });

  it('says why there is no comparison when there is no forecast', async () => {
    const prognose = (v?: string) => Promise.resolve(v ? met2026_1(lhOntbreekt) : lhOntbreekt);
    toon(`${PAD}?vergelijk=2026.1`, lezer({ prognose }));

    expect(
      await screen.findByText(
        'We kunnen nu geen prognose maken. Daarom kunnen we de versies niet vergelijken.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it.each([
    ['unknown', '2025.9', probleem(404, 'regelversie')],
    ['malformed', '<script>', probleem(400)],
  ])(
    "shows the API's refusal of an %s version, and keeps the cards",
    async (_naam, vergelijk, fout) => {
      const prognose = (v?: string) =>
        v === undefined ? Promise.resolve(bram) : Promise.reject(fout);
      toon(`${PAD}?vergelijk=${encodeURIComponent(vergelijk)}`, lezer({ prognose }));

      expect(await screen.findByText(fout.title)).toBeInTheDocument();
      expect(screen.getByText(fout.burgerActie ?? 'geen')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Probeer opnieuw' })).toBeNull();
      expect(kaart(HUIDIG)).toBeInTheDocument();
      expect(kaart(EERDER)).toBeInTheDocument();
      // What somebody put in the address is not shown as the page's own words.
      expect(screen.getByRole('main').textContent).not.toContain(vergelijk);
      await expectNoAxeViolations(document.body);
    }
  );

  it('offers Probeer opnieuw when the rule engine is down, and keeps the cards', async () => {
    const prognose = vi
      .fn<Lees['prognose']>()
      .mockRejectedValueOnce(probleem(503))
      .mockImplementation((v) => Promise.resolve(v ? met2026_1(bram) : bram));
    toon(`${PAD}?vergelijk=2026.1`, lezer({ prognose }));

    const opnieuw = await screen.findByRole('button', { name: 'Probeer opnieuw' });
    expect(kaart(EERDER)).toBeInTheDocument();
    await userEvent.setup().click(opnieuw);
    expect(await screen.findByRole('table', { name: TABEL })).toBeInTheDocument();
  });

  it('shows the cards only for the current version, and asks for no forecast', async () => {
    const lees = lezer();
    toon(`${PAD}?vergelijk=2026.2`, lees);

    await screen.findByRole('region', { name: HUIDIG });
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    expect(lees.prognose).not.toHaveBeenCalled();
  });

  it('keeps the cards and moves the focus to the comparison after a choice', async () => {
    const tweede = wachtendeGegevens<Prognose>();
    const prognose = (v?: string) => (v === undefined ? Promise.resolve(bram) : tweede.promise);
    const router = toon(PAD, lezer({ prognose }));

    await userEvent.setup().click(await screen.findByRole('button', { name: KNOP }));

    await waitFor(() => expect(router.state.location.search).toBe('?vergelijk=2026.1'));
    const kop = await screen.findByRole('heading', { level: 2, name: VERGELIJKING });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kaart(EERDER)).toBeInTheDocument();
    expect(within(kaart(VERGELIJKING)).getByText('Gegevens laden…')).toBeInTheDocument();
    await act(async () => {
      tweede.resolve(met2026_1(bram));
      await tweede.promise;
    });
    expect(await screen.findByRole('table', { name: TABEL })).toBeInTheDocument();
    expect(kop).toHaveFocus();

    // Back takes the comparison away, with the heading that had the focus: the H1 gets it.
    await act(() => router.navigate(-1));
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull());
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
  });
});
