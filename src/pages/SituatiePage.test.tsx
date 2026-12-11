// @vitest-environment jsdom
// Screen 1b, Uw persoonlijke situatie (spec, "1b. Uw persoonlijke situatie" and "Shared states"),
// from the contract's examples of GET /situatie. The page presents what the API sends: the rule
// texts, the scope outcome and the actions are the API's.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { Probleem, Situatie } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { mislukteGegevens, renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import { SituatiePage } from './SituatiePage';

const voorbeelden = contractExamples('getSituatie', 200);
const bram = Situatie.parse(voorbeelden.bram);
const onbereikbaar = Situatie.parse(voorbeelden['operaton-onbereikbaar']);

const F01 =
  'U valt binnen deze berekening. U woont in Nederland en u hebt inkomsten uit AOW, pensioen of lijfrente.';
const F02 =
  'U hebt het hele jaar 2026 de AOW-leeftijd. Daarom betaalt u een lager tarief in de eerste belastingschijf. Die schijf loopt voor u tot € 38.883.';

// Out of scope is in no baseline scenario and the contract has no example of it (spec, 1b): the
// Bram example with F01's "no", the spec's example reason and the API's action.
const WAARSCHUWING =
  'U woont volgens de Belastingdienst niet in Nederland. Dan kunnen we uw belasting hier niet berekenen.';
const buitenScope = Situatie.parse({
  ...bram,
  binnenScope: false,
  uitleg: [{ code: 'F01', tekst: WAARSCHUWING }],
  acties: [
    {
      type: 'vraag-advies-belastingdienst',
      titel: 'Vraag de Belastingdienst om advies',
      tekst:
        'Uw situatie past niet in deze berekening. De Belastingdienst kan u vertellen wat voor u geldt.',
    },
  ],
});

const toon = (situatie: unknown) =>
  renderPagina({
    patroon: '/situatie',
    pad: '/situatie',
    data: { situatie },
    element: <SituatiePage />,
  });

const H1 = 'Uw persoonlijke situatie';
const STAP = 'Stap 1 van 8: Persoonlijke situatie';

/** The value of a row of the data list, by its label. */
const rij = (label: string) => {
  const dt = screen.getByText(label, { selector: 'dt' });
  const dd = dt.nextElementSibling;
  if (!(dd instanceof HTMLElement)) throw new Error(`No value for ${label}`);
  return dd;
};

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SituatiePage', () => {
  it('shows the step above the H1, describing it, and the introduction', async () => {
    toon(Promise.resolve(bram));

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    // Focus moves in an effect after the H1 is committed: wait for it, not only for the H1.
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription(STAP);
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/');
    expect(
      screen.getByText(
        'Deze gegevens bepalen hoe we uw belasting berekenen. We hebben ze opgehaald bij de organisaties die ze bijhouden.'
      )
    ).toBeInTheDocument();
  });

  it("shows Bram's data, each with its source and peildatum", async () => {
    toon(Promise.resolve(bram));
    await screen.findByText('12 mei 1958');

    expect([...document.querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([
      'Geboortedatum',
      'AOW',
      'Fiscale partner',
      'Woonland voor de belasting',
    ]);
    const regels = [
      ['Geboortedatum', '12 mei 1958', 'Bron: BRP · peildatum 31 augustus 2026'],
      ['AOW', 'Ja, sinds 12 mei 2025', 'Bron: SVB · peildatum 31 augustus 2026'],
      ['Fiscale partner', 'Ja', 'Bron: Belastingdienst · peildatum 31 augustus 2026'],
      [
        'Woonland voor de belasting',
        'Nederland',
        'Bron: Belastingdienst · peildatum 31 augustus 2026',
      ],
    ] as const;
    for (const [label, waarde, bron] of regels) {
      const dd = rij(label);
      expect(within(dd).getByText(waarde)).toBeInTheDocument();
      expect(within(dd).getByText(bron)).toBeInTheDocument();
    }
  });

  it("shows the API's F01 and F02 texts, the contact line and the step button", async () => {
    toon(Promise.resolve(bram));

    const kaart = await screen.findByRole('region', {
      name: 'Wat betekent dit voor de berekening?',
    });
    const alineas = [...kaart.querySelectorAll('p')].map((p) => p.textContent);
    expect(alineas).toEqual([F01, F02]);
    expect(
      screen.getByText(
        'Klopt een gegeven niet? Neem dan contact op met de organisatie die het bijhoudt. Wij kunnen het niet voor u veranderen.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Naar uw inkomsten' })).toHaveAttribute(
      'href',
      '/inkomsten'
    );
    expect(screen.queryByText('Vraag de Belastingdienst om advies')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await expectNoAxeViolations(document.body);
  });

  // Owner's decision of 11 December 2026 (next-step link): `Volgende stap ›` where the page's
  // forward button is plain navigation, to the same address; not out of scope.
  it('links Volgende stap to where Naar uw inkomsten leads', async () => {
    toon(Promise.resolve(bram));

    const knop = await screen.findByRole('link', { name: 'Naar uw inkomsten' });
    const volgende = await screen.findByRole('link', { name: 'Volgende stap' });
    expect(volgende).toHaveAttribute('href', '/inkomsten');
    expect(volgende).toHaveAttribute('href', knop.getAttribute('href'));
    const kop = screen.getByRole('heading', { level: 1, name: H1 });
    expect(volgende.compareDocumentPosition(kop) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(kop).toHaveAccessibleDescription(STAP);
    await expectNoAxeViolations(document.body);
  });

  it('shows no Volgende stap out of scope, where the API’s action replaces the button', async () => {
    toon(Promise.resolve(buitenScope));

    await screen.findByRole('region', { name: 'Vraag de Belastingdienst om advies' });
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toBeInTheDocument();
  });

  it('shows the H1 at once and the data loading', async () => {
    const gegevens = wachtendeGegevens<Situatie>();
    toon(gegevens.promise);

    const kop = await screen.findByRole('heading', { level: 1, name: H1 });
    expect(kop).toHaveAccessibleDescription(STAP);
    const laden = screen.getByRole('status');
    expect(laden).toHaveTextContent('Gegevens laden…');
    expect(laden).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('link', { name: 'Naar uw inkomsten' })).toBeNull();
    await expectNoAxeViolations(document.body);

    await act(async () => {
      gegevens.resolve(bram);
      await gegevens.promise;
    });
    expect(await screen.findByText('12 mei 1958')).toBeInTheDocument();
    expect(screen.queryByText('Gegevens laden…')).toBeNull();
  });

  it("shows the API's error in the card, under the H1", async () => {
    const probleem = Probleem.parse(contractExample('getSituatie', 500));
    toon(mislukteGegevens(new ApiError(probleem)));

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent(probleem.title);
    expect(screen.getByText(probleem.burgerActie)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: H1 })).toHaveAccessibleDescription(STAP);
    expect(screen.queryByRole('link', { name: 'Naar uw inkomsten' })).toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it("out of scope, shows the API's warning and action instead of the step button", async () => {
    toon(Promise.resolve(buitenScope));

    const kaart = await screen.findByRole('region', {
      name: 'Wat betekent dit voor de berekening?',
    });
    expect(within(kaart).getByText(WAARSCHUWING)).toBeInTheDocument();
    expect(within(kaart).queryByText(F01)).toBeNull();
    const actie = screen.getByRole('region', { name: 'Vraag de Belastingdienst om advies' });
    expect(
      within(actie).getByText(
        'Uw situatie past niet in deze berekening. De Belastingdienst kan u vertellen wat voor u geldt.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Naar uw inkomsten' })).toBeNull();
    // The person data still shows.
    expect(screen.getByText('12 mei 1958')).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('shows the fallback text when the rule engine is unavailable, and keeps the button', async () => {
    toon(Promise.resolve(onbereikbaar));

    const kaart = await screen.findByRole('region', {
      name: 'Wat betekent dit voor de berekening?',
    });
    expect(within(kaart).getByText('Deze uitleg is nu niet beschikbaar.')).toBeInTheDocument();
    expect(within(kaart).queryByText(F01)).toBeNull();
    expect(screen.queryByText(WAARSCHUWING)).toBeNull();
    expect(screen.getByText('Ja, sinds 12 mei 2025')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Naar uw inkomsten' })).toHaveAttribute(
      'href',
      '/inkomsten'
    );
    await expectNoAxeViolations(document.body);
  });

  it('keeps the row of a value the source did not deliver, as Niet bekend without a source', async () => {
    const persoon = { ...bram.persoon, fiscalePartner: undefined };
    toon(Promise.resolve(Situatie.parse({ ...bram, persoon })));
    await screen.findByText('12 mei 1958');

    const dd = rij('Fiscale partner');
    expect(dd.textContent).toBe('Niet bekend');
    expect(within(dd).queryByText(/^Bron:/)).toBeNull();
    expect(dd.textContent).not.toMatch(/Nee/);
    await expectNoAxeViolations(document.body);
  });

  it('writes a fiscal partner the source says is absent as Nee', async () => {
    const fiscalePartner = { ...bram.persoon.fiscalePartner!, waarde: false };
    toon(
      Promise.resolve(Situatie.parse({ ...bram, persoon: { ...bram.persoon, fiscalePartner } }))
    );
    await screen.findByText('12 mei 1958');

    expect(within(rij('Fiscale partner')).getByText('Nee')).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  // Coordinator's ruling of 11 December 2026 (Task 25 review I1): after a successful retry, focus
  // is at the start of the restored content, so a screen reader goes on with the first data row,
  // not with the uitleg card's heading further down.
  it('after Probeer opnieuw, puts focus before the person data', async () => {
    const user = userEvent.setup();
    const probleem = Probleem.parse(contractExample('getSituatie', 500));
    const loader = vi
      .fn<() => { situatie: Promise<Situatie> }>()
      .mockImplementationOnce(() => ({ situatie: mislukteGegevens(new ApiError(probleem)) }))
      .mockImplementation(() => ({ situatie: Promise.resolve(bram) }));
    renderPagina({ patroon: '/situatie', pad: '/situatie', loader, element: <SituatiePage /> });

    await user.click(await screen.findByRole('button', { name: 'Probeer opnieuw' }));
    await screen.findByText('12 mei 1958');

    const inhoud = await waitFor(() => {
      const actief = document.activeElement as HTMLElement;
      expect(actief).not.toBe(document.body);
      expect(actief).toHaveAttribute('tabindex', '-1');
      return actief;
    });
    // Nothing comes before the first data row: the content starts with its label.
    expect(inhoud.textContent?.startsWith('Geboortedatum12 mei 1958')).toBe(true);
    expect(inhoud.querySelector('dt')).toHaveTextContent('Geboortedatum');
    expect(
      screen.getByRole('heading', { level: 2, name: 'Wat betekent dit voor de berekening?' })
    ).not.toHaveFocus();
    expect(loader).toHaveBeenCalledTimes(2);
    await expectNoAxeViolations(document.body);
  });
});
