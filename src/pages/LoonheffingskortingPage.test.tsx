// @vitest-environment jsdom
// Screen 3, Controleer uw loonheffingskorting (spec, "3. Controleer uw loonheffingskorting" and
// "Shared states"), from the contract's examples of GET /loonheffingskorting. The rows, their
// statuses and origins, the sentence of an ONBEKEND row and the F11 signal with its texts are the
// API's; the page presents them.
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { Loonheffingskorting, Probleem } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { mislukteGegevens, renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import { LoonheffingskortingPage } from './LoonheffingskortingPage';

const voorbeelden = contractExamples('listLoonheffingskorting', 200);
const bram = Loonheffingskorting.parse(voorbeelden.bram);
const onbekend = Loonheffingskorting.parse(voorbeelden['lhk-onbekend']);
const zonderOperaton = Loonheffingskorting.parse(voorbeelden['operaton-onbereikbaar']);
// No signal (as scenario lhk-een): the contract has no example of it; the decision answers
// `meervoudigeLoonheffingskorting: false` without a text (Task 14). Bram's rows, the signal off.
const zonderSignaal: Loonheffingskorting = {
  ...bram,
  signaal: { meervoudigeLoonheffingskorting: false },
};

const H1 = 'Controleer uw loonheffingskorting';
const STAP = 'Stap 3 van 8: Inkomsten en inhoudingen controleren';
const VRAAG = 'Wordt de loonheffingskorting bij deze instanties toegepast?';
const NIETS_VERANDEREN =
  'Wij veranderen niets bij de instanties. Wilt u de korting ergens uitzetten? Dat ziet u in de laatste stap.';
const ONBEKEND_ZIN = 'We weten niet of de korting hier aanstaat. We tellen dit niet als nee.';
const SIGNAAL_3 =
  'Aandachtspunt: de loonheffingskorting staat bij 3 instanties aan. Dat mag maar bij één instantie. Daardoor wordt er waarschijnlijk te weinig belasting ingehouden.';
const SIGNAAL_2 =
  'Aandachtspunt: de loonheffingskorting staat bij 2 instanties aan. Dat mag maar bij één instantie. Daardoor wordt er waarschijnlijk te weinig belasting ingehouden.';
const AANVULLING =
  'Bij Recycle Steel BV weten we het niet. Misschien staat de korting daar ook aan.';

const toon = (loonheffingskorting: unknown) =>
  renderPagina({
    patroon: '/loonheffingskorting',
    pad: '/loonheffingskorting',
    data: { loonheffingskorting },
    element: <LoonheffingskortingPage />,
  });

const rij = (naam: string) => within(screen.getByRole('region', { name: naam }));
const waarschuwing = () => document.querySelector('.utrecht-alert--warning');

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LoonheffingskortingPage', () => {
  it('shows the step above the H1, describing it, and the question', async () => {
    toon(Promise.resolve(bram));

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/inkomsten');
    expect(screen.getByText(VRAAG)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it("shows one row per source, in the API's order, with its label, origin and link", async () => {
    toon(Promise.resolve(bram));
    await screen.findByRole('region', { name: 'SVB — AOW' });

    expect(screen.getAllByRole('heading', { level: 2 }).map((kop) => kop.textContent)).toEqual([
      'SVB — AOW',
      'Metabo BV — Pensioen',
      'Recycle Steel BV — Pensioen',
      'Verzekeraar Zekerheid — Lijfrente',
    ]);
    const regels = [
      ['SVB — AOW', 'JA', 'Volgens SVB · peildatum 31 augustus 2026', 'b-3k9q'],
      ['Metabo BV — Pensioen', 'JA', 'Volgens Metabo BV · peildatum 31 augustus 2026', 'b-7m2x'],
      [
        'Recycle Steel BV — Pensioen',
        'JA',
        'Volgens Recycle Steel BV · peildatum 31 augustus 2026',
        'b-p4tz',
      ],
      ['Verzekeraar Zekerheid — Lijfrente', 'NEE', 'Door u opgegeven', 'b-9fwd'],
    ] as const;
    for (const [naam, label, herkomst, bronId] of regels) {
      const bron = rij(naam);
      expect(bron.getByText(label)).toBeInTheDocument();
      expect(bron.getByText(herkomst)).toBeInTheDocument();
      expect(bron.getByRole('link', { name: 'Wijzigen' })).toHaveAttribute(
        'href',
        `/loonheffingskorting/${bronId}`
      );
      expect(bron.queryByText(ONBEKEND_ZIN)).toBeNull();
    }
    await expectNoAxeViolations(document.body);
  });

  it('gives an ONBEKEND row its sentence and the link Opgeven', async () => {
    toon(Promise.resolve(onbekend));

    const recycle = within(
      await screen.findByRole('region', { name: 'Recycle Steel BV — Pensioen' })
    );
    expect(recycle.getByText('ONBEKEND')).toBeInTheDocument();
    expect(recycle.getByText(ONBEKEND_ZIN)).toBeInTheDocument();
    expect(
      recycle.getByText('Volgens Recycle Steel BV · peildatum 31 augustus 2026')
    ).toBeInTheDocument();
    expect(recycle.getByRole('link', { name: 'Opgeven' })).toHaveAttribute(
      'href',
      '/loonheffingskorting/b-p4tz'
    );
    expect(recycle.queryByRole('link', { name: 'Wijzigen' })).toBeNull();
    expect(rij('SVB — AOW').getByRole('link', { name: 'Wijzigen' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Opgeven' })).toHaveLength(1);
    await expectNoAxeViolations(document.body);
  });

  it("shows the API's signal as a warning", async () => {
    toon(Promise.resolve(bram));

    const tekst = await screen.findByText(SIGNAAL_3);
    expect(waarschuwing()).toContainElement(tekst);
    expect(screen.queryByText(/weten we het niet/)).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it("adds the API's sentence about an unknown payer to the warning", async () => {
    toon(Promise.resolve(onbekend));

    const tekst = await screen.findByText(SIGNAAL_2);
    expect(waarschuwing()).toContainElement(tekst);
    expect(waarschuwing()).toContainElement(screen.getByText(AANVULLING));
    await expectNoAxeViolations(document.body);
  });

  it('shows no warning when the decision gives no signal', async () => {
    toon(Promise.resolve(zonderSignaal));

    await screen.findByRole('region', { name: 'SVB — AOW' });
    expect(waarschuwing()).toBeNull();
    expect(screen.queryByText(/^Aandachtspunt/)).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it("shows the API's fallback text and no warning when the rule engine is unavailable", async () => {
    toon(Promise.resolve(zonderOperaton));

    expect(await screen.findByText('Deze uitleg is nu niet beschikbaar.')).toBeInTheDocument();
    expect(waarschuwing()).toBeNull();
    expect(screen.queryByText(/^Aandachtspunt/)).toBeNull();
    // The rows still show.
    expect(rij('SVB — AOW').getByText('JA')).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('says nothing changes at the payers and offers Klopt, ga verder', async () => {
    toon(Promise.resolve(bram));

    expect(await screen.findByText(NIETS_VERANDEREN)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Klopt, ga verder' })).toHaveAttribute(
      'href',
      '/inkomen'
    );
  });

  // Owner's decision of 11 December 2026 (next-step link): `Volgende stap ›` to where
  // `Klopt, ga verder` leads, and only while that button is there.
  it('links Volgende stap to where Klopt, ga verder leads', async () => {
    toon(Promise.resolve(bram));

    const knop = await screen.findByRole('link', { name: 'Klopt, ga verder' });
    const volgende = await screen.findByRole('link', { name: 'Volgende stap' });
    expect(volgende).toHaveAttribute('href', '/inkomen');
    expect(volgende).toHaveAttribute('href', knop.getAttribute('href'));
    await expectNoAxeViolations(document.body);
  });

  it('shows the H1 and the question at once and the rows loading', async () => {
    const gegevens = wachtendeGegevens<Loonheffingskorting>();
    toon(gegevens.promise);

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByText(VRAAG)).toBeInTheDocument();
    const laden = screen.getByRole('status');
    expect(laden).toHaveTextContent('Gegevens laden…');
    expect(laden).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('link', { name: 'Klopt, ga verder' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    await expectNoAxeViolations(document.body);

    await act(async () => {
      gegevens.resolve(bram);
      await gegevens.promise;
    });
    expect(await screen.findByRole('region', { name: 'SVB — AOW' })).toBeInTheDocument();
    expect(screen.queryByText('Gegevens laden…')).toBeNull();
  });

  it("shows the API's error in the card, under the H1", async () => {
    const probleem = Probleem.parse(contractExample('listLoonheffingskorting', 500));
    toon(mislukteGegevens(new ApiError(probleem)));

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent(probleem.title);
    expect(screen.getByText(probleem.burgerActie)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: H1 })).toHaveAccessibleDescription(STAP);
    expect(screen.queryByRole('link', { name: 'Klopt, ga verder' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  // After 3b saved an answer the page loads again: the old rows never stay on screen while the
  // new ones are on their way.
  it('shows Gegevens laden… again when the data is loaded again, never the old rows', async () => {
    const tweede = wachtendeGegevens<Loonheffingskorting>();
    const loader = vi
      .fn()
      .mockReturnValueOnce({ loonheffingskorting: Promise.resolve(onbekend) })
      .mockReturnValueOnce({ loonheffingskorting: tweede.promise });
    const router = renderPagina({
      patroon: '/loonheffingskorting',
      pad: '/loonheffingskorting',
      loader,
      element: <LoonheffingskortingPage />,
    });
    expect(await screen.findByText(ONBEKEND_ZIN)).toBeInTheDocument();

    await act(async () => {
      await router.revalidate();
    });

    expect(screen.getByRole('status')).toHaveTextContent('Gegevens laden…');
    expect(screen.queryByText(ONBEKEND_ZIN)).toBeNull();
    expect(screen.queryByText(SIGNAAL_2)).toBeNull();

    const nee = {
      ...onbekend,
      rijen: onbekend.rijen.map((r) =>
        r.bronId === 'b-p4tz'
          ? {
              bronId: r.bronId,
              naam: r.naam,
              uitvoerder: r.uitvoerder,
              status: 'NEE' as const,
              herkomst: 'BURGER' as const,
            }
          : r
      ),
      signaal: {
        meervoudigeLoonheffingskorting: true,
        tekst: SIGNAAL_2,
      },
    };
    await act(async () => {
      tweede.resolve(nee);
      await tweede.promise;
    });
    const recycle = within(
      await screen.findByRole('region', { name: 'Recycle Steel BV — Pensioen' })
    );
    expect(recycle.getByText('NEE')).toBeInTheDocument();
    expect(recycle.getByText('Door u opgegeven')).toBeInTheDocument();
    expect(recycle.getByRole('link', { name: 'Wijzigen' })).toBeInTheDocument();
    expect(screen.queryByText(AANVULLING)).toBeNull();
  });
});
