// @vitest-environment jsdom
// The shared UI components: each renders from its props alone (fetch fails the test), takes
// its text as props, and has no axe violations.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { expectNoAxeViolations } from '../test/axe';
import { renderMetRouter, verbodenFetch } from '../test/render';
import { ActieKaart } from './ActieKaart';
import { BronKaart } from './BronKaart';
import { ContentCard } from './ContentCard';
import { DataList } from './DataList';
import { ErrorState } from './ErrorState';
import { ExterneLink } from './ExterneLink';
import { KnopLink } from './KnopLink';
import { LoadState } from './LoadState';
import { Melding } from './Melding';
import { PageTitle } from './PageTitle';
import { StapIndicator } from './StapIndicator';
import { StatusLabel, toonVan } from './StatusLabel';
import { Tabel } from './Tabel';
import { Toelichting } from './Toelichting';
import { Voortgang } from './Voortgang';

// An amount as Testing Library matches it: its default normaliser turns the no-break space Intl
// puts after the euro sign into an ordinary space (src/lib/format.test.ts checks the real one).
const euro = (bedrag: string) => `€ ${bedrag}`;

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('PageTitle', () => {
  it('renders the H1, sets the document title and moves focus to the H1 after navigation', async () => {
    const { container } = renderMetRouter(<PageTitle titel="Uw belastingprognose" />);

    const kop = await screen.findByRole('heading', { level: 1, name: 'Uw belastingprognose' });
    await waitFor(() => expect(kop).toHaveFocus());
    // No VITE_SITE_URL in tests: no marker.
    expect(document.title).toBe('Uw belastingprognose - Persoonlijke Assistent');
    await expectNoAxeViolations(container);
  });

  // The skip link stays first in the tab order when the document is opened (spec, "The shell").
  it('leaves focus alone on the first load of the document', async () => {
    renderMetRouter(<PageTitle titel="Uw belastingprognose" />, '/', { eersteLading: true });

    const kop = await screen.findByRole('heading', { level: 1, name: 'Uw belastingprognose' });
    // The title is set in the same effect that would move focus: once it is there, the effect has
    // run, so the focus check below is not vacuous.
    await waitFor(() =>
      expect(document.title).toBe('Uw belastingprognose - Persoonlijke Assistent')
    );
    expect(kop).not.toHaveFocus();
  });

  it.each([
    ['https://acc.pa.open-regels.nl', 'Uw belastingprognose - ACC - Persoonlijke Assistent'],
    ['https://pa.open-regels.nl', 'Uw belastingprognose - Persoonlijke Assistent'],
  ])('takes the marker from the build for %s', async (url, titel) => {
    vi.stubEnv('VITE_SITE_URL', url);

    renderMetRouter(<PageTitle titel="Uw belastingprognose" />);

    await screen.findByRole('heading', { level: 1 });
    // The title is set in an effect after the H1 renders: wait for it rather than assume it.
    await waitFor(() => expect(document.title).toBe(titel));
  });
});

// Owner's decision of 11 December 2026 (Task 25): on a step page the step stays above the H1,
// and the H1 is described by the step text, so a screen reader announces the step on arrival.
describe('PageTitle on a step page', () => {
  const stap = { nummer: 1, totaal: 8, naam: 'Persoonlijke situatie', vorige: '/' };

  it('shows the step above the H1 and describes the H1 with the step text', async () => {
    const { container } = renderMetRouter(
      <PageTitle titel="Uw persoonlijke situatie" stap={stap} />
    );

    const kop = await screen.findByRole('heading', { level: 1, name: 'Uw persoonlijke situatie' });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(kop).toHaveAccessibleDescription('Stap 1 van 8: Persoonlijke situatie');
    const stapTekst = screen.getByText('Stap 1 van 8: Persoonlijke situatie');
    const vorige = screen.getByRole('link', { name: 'Vorige stap' });
    expect(vorige).toHaveAttribute('href', '/');
    // Step text, then `Vorige stap`, then the H1, in document order.
    expect(stapTekst.compareDocumentPosition(kop) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(vorige.compareDocumentPosition(kop) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expectNoAxeViolations(container);
  });

  it('puts Vorige stap, then Volgende stap, then the H1, described by the step text only', async () => {
    const { container } = renderMetRouter(
      <PageTitle titel="Uw persoonlijke situatie" stap={{ ...stap, volgende: '/inkomsten' }} />
    );

    const kop = await screen.findByRole('heading', { level: 1, name: 'Uw persoonlijke situatie' });
    const vorige = screen.getByRole('link', { name: 'Vorige stap' });
    const volgende = screen.getByRole('link', { name: 'Volgende stap' });
    expect(volgende).toHaveAttribute('href', '/inkomsten');
    expect(
      vorige.compareDocumentPosition(volgende) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(volgende.compareDocumentPosition(kop) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(kop).toHaveAccessibleDescription('Stap 1 van 8: Persoonlijke situatie');
    await expectNoAxeViolations(container);
  });

  it('leaves the H1 of a page without a step undescribed', async () => {
    renderMetRouter(<PageTitle titel="Mijn account" />);

    const kop = await screen.findByRole('heading', { level: 1, name: 'Mijn account' });
    expect(kop).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(/^Stap /)).toBeNull();
  });
});

describe('StapIndicator', () => {
  it('names the step and links to the previous one', async () => {
    const { container } = renderMetRouter(
      <StapIndicator nummer={2} totaal={8} naam="Inkomstenbronnen" vorige="/situatie" />
    );

    expect(await screen.findByText('Stap 2 van 8: Inkomstenbronnen')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Vorige stap' })).toHaveAttribute('href', '/situatie');
    await expectNoAxeViolations(container);
  });

  it('has no back link without a previous step', async () => {
    renderMetRouter(<StapIndicator nummer={1} totaal={8} naam="Persoonlijke situatie" />);

    expect(await screen.findByText('Stap 1 van 8: Persoonlijke situatie')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  // Owner's decision of 11 December 2026 (next-step link): `Volgende stap ›` opposite
  // `‹ Vorige stap`, only where the page gives a next target.
  it('links to the next step after the previous one when given a target', async () => {
    const user = userEvent.setup();
    const { container } = renderMetRouter(
      <StapIndicator
        nummer={2}
        totaal={8}
        naam="Inkomstenbronnen"
        vorige="/situatie"
        volgende="/loonheffingskorting"
      />
    );

    const volgende = await screen.findByRole('link', { name: 'Volgende stap' });
    expect(volgende).toHaveAttribute('href', '/loonheffingskorting');
    // The chevron is decorative: the name is the text alone.
    expect(volgende.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    const vorige = screen.getByRole('link', { name: 'Vorige stap' });
    await user.tab();
    expect(vorige).toHaveFocus();
    await user.tab();
    expect(volgende).toHaveFocus();
    await expectNoAxeViolations(container);
  });

  it('has no next link without a target', async () => {
    renderMetRouter(
      <StapIndicator nummer={2} totaal={8} naam="Inkomstenbronnen" vorige="/situatie" />
    );

    expect(await screen.findByRole('link', { name: 'Vorige stap' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
  });

  it('shows the next link once a pending target arrives', async () => {
    let geef: (pad: string | undefined) => void = () => {};
    const volgende = new Promise<string | undefined>((resolve) => {
      geef = resolve;
    });
    renderMetRouter(
      <StapIndicator
        nummer={3}
        totaal={8}
        naam="Controleren"
        vorige="/inkomsten"
        volgende={volgende}
      />
    );

    expect(await screen.findByRole('link', { name: 'Vorige stap' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
    await act(async () => {
      geef('/inkomen');
      await volgende;
    });
    expect(await screen.findByRole('link', { name: 'Volgende stap' })).toHaveAttribute(
      'href',
      '/inkomen'
    );
  });

  it('shows no next link when a pending target turns out to be none', async () => {
    const volgende = Promise.resolve(undefined);
    renderMetRouter(
      <StapIndicator
        nummer={1}
        totaal={8}
        naam="Persoonlijke situatie"
        vorige="/"
        volgende={volgende}
      />
    );

    expect(await screen.findByRole('link', { name: 'Vorige stap' })).toBeInTheDocument();
    await act(async () => {
      await volgende;
    });
    expect(screen.queryByRole('link', { name: 'Volgende stap' })).toBeNull();
  });
});

describe('ContentCard', () => {
  it('renders its title as a heading and its content', async () => {
    const { container } = render(
      <ContentCard titel="Wat kunt u verwachten?">
        <p>Inhoud</p>
      </ContentCard>
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Wat kunt u verwachten?' })
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Wat kunt u verwachten?' })).toHaveTextContent(
      'Inhoud'
    );
    await expectNoAxeViolations(container);
  });

  it('puts something beside its title, such as a status label', () => {
    render(
      <ContentCard titel="Prognose" kopniveau={3} bijTitel={<span>INDICATIEF</span>}>
        <p>Inhoud</p>
      </ContentCard>
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Prognose' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Prognose' })).toHaveTextContent('INDICATIEF');
  });
});

describe('BronKaart', () => {
  it('shows the source with its yearly amount, its label and its details', async () => {
    const { container } = render(
      <BronKaart
        titel="AOW — SVB"
        bedrag={12000}
        label={<StatusLabel status="ACTUEEL" tekst="ACTUEEL" />}
      >
        <p>Nog verwacht: € 3.700</p>
      </BronKaart>
    );

    const kaart = screen.getByRole('region', { name: 'AOW — SVB' });
    expect(within(kaart).getByText(euro('12.000'))).toBeInTheDocument();
    expect(within(kaart).getByText('ACTUEEL')).toBeInTheDocument();
    expect(within(kaart).getByText('Nog verwacht: € 3.700')).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('shows no amount when the API sent none, never 0', () => {
    render(
      <BronKaart titel="Pensioen — Metabo BV">
        <p>Ingehouden loonheffing ontbreekt.</p>
      </BronKaart>
    );

    expect(screen.getByRole('region', { name: 'Pensioen — Metabo BV' })).not.toHaveTextContent('€');
  });
});

describe('StatusLabel', () => {
  it.each([
    ['BEREKEND', 'succes'],
    ['INDICATIEF', 'waarschuwing'],
    ['NIET_BEREKENBAAR', 'fout'],
    ['ACTUEEL', 'succes'],
    ['ONVOLLEDIG', 'waarschuwing'],
    ['DOOR_U_OPGEGEVEN', 'info'],
    ['JA', 'info'],
    ['NEE', 'neutraal'],
    ['ONBEKEND', 'waarschuwing'],
    ['REFERENTIE', 'neutraal'],
    ['SIMULATIE', 'info'],
    ['AANVULLEN', 'waarschuwing'],
  ] as const)(
    'shows the text for %s, in the %s tone that only supports it',
    async (status, toon) => {
      const { container } = render(<StatusLabel status={status} tekst={`TEKST ${status}`} />);

      const label = screen.getByText(`TEKST ${status}`);
      expect(toonVan(status)).toBe(toon);
      expect(label.className).toMatch(new RegExp(toon));
      await expectNoAxeViolations(container);
    }
  );
});

describe('DataList', () => {
  it('renders labels and values as a description list, with source and peildatum', async () => {
    const { container } = render(
      <DataList
        items={[
          {
            label: 'Geboortedatum',
            waarde: '12 mei 1958',
            toelichting: 'Bron: BRP · peildatum 31 augustus 2026',
          },
          { label: 'Fiscale partner', waarde: 'Ja' },
        ]}
      />
    );

    expect([...container.querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([
      'Geboortedatum',
      'Fiscale partner',
    ]);
    const [eerste] = container.querySelectorAll('dd');
    expect(eerste).toHaveTextContent('12 mei 1958');
    expect(eerste).toHaveTextContent('Bron: BRP · peildatum 31 augustus 2026');
    await expectNoAxeViolations(container);
  });

  // Owner's decision of 11 December 2026 (Task 25): no row is ever dropped. The page gives a
  // value the source did not deliver its own text (`Niet bekend`) and no source line.
  it('renders every row it is given, also one with an empty value or no source line', async () => {
    const { container } = render(
      <DataList
        items={[
          { label: 'Fiscale partner', waarde: 'Niet bekend' },
          { label: 'Woonland voor de belasting', waarde: undefined },
          { label: 'Geboortedatum', waarde: '12 mei 1958' },
        ]}
      />
    );

    expect([...container.querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([
      'Fiscale partner',
      'Woonland voor de belasting',
      'Geboortedatum',
    ]);
    const [eerste] = container.querySelectorAll('dd');
    expect(eerste?.textContent).toBe('Niet bekend');
    await expectNoAxeViolations(container);
  });
});

describe('Tabel', () => {
  it('renders a table with a caption, row headers and a total row', async () => {
    const { container } = render(
      <Tabel
        caption="Inkomen per bron"
        kolommen={['Bron', 'Heel 2026']}
        rijen={[
          { sleutel: 'b-3k9q', kop: 'AOW — SVB', cellen: [euro('12.000')] },
          { sleutel: 'b-7m2x', kop: 'Metabo BV', cellen: [euro('25.000')] },
        ]}
        totaal={{ sleutel: 'totaal', kop: 'Totaal', cellen: [euro('37.000')] }}
        getallen
      />
    );

    const tabel = screen.getByRole('table', { name: 'Inkomen per bron' });
    expect(within(tabel).getByRole('rowheader', { name: 'Metabo BV' })).toBeInTheDocument();
    expect(
      within(tabel)
        .getAllByRole('columnheader')
        .map((th) => th.textContent)
    ).toEqual(['Bron', 'Heel 2026']);
    expect(tabel.querySelector('tfoot')).toHaveTextContent(`Totaal${euro('37.000')}`);
    expect(within(tabel).getAllByRole('cell')[0]?.className).toMatch(/getal/);
    await expectNoAxeViolations(container);
  });

  it('adds no Tab stop while the table fits', () => {
    render(<Tabel caption="Inkomen per bron" kolommen={['Bron']} rijen={[]} />);

    expect(screen.queryByRole('region')).toBeNull();
    expect(document.querySelector('[tabindex]')).toBeNull();
  });

  it('is a named Tab stop when it scrolls sideways, so the keyboard can scroll it', async () => {
    // jsdom lays nothing out: a wrapper wider inside than it shows, as a table on a phone.
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    try {
      const { container } = render(
        <Tabel
          caption="Inkomen per bron"
          kolommen={['Bron', 'Heel 2026']}
          rijen={[{ sleutel: 'b-3k9q', kop: 'AOW — SVB', cellen: [euro('12.000')] }]}
          getallen
        />
      );

      const regio = await screen.findByRole('region', { name: 'Inkomen per bron' });
      expect(regio).toHaveAttribute('tabindex', '0');
      expect(regio).toContainElement(screen.getByRole('table', { name: 'Inkomen per bron' }));
      await expectNoAxeViolations(container);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('can hide its caption visually', () => {
    render(
      <Tabel
        caption="Opbouw"
        verborgenBijschrift
        kolommen={['Onderdeel', 'Bedrag']}
        rijen={[{ sleutel: 'a', kop: 'Heffingskortingen', cellen: ['− € 1.466,12'] }]}
      />
    );

    const tabel = screen.getByRole('table', { name: 'Opbouw' });
    expect(tabel.querySelector('caption')?.className).toMatch(/verborgen/);
    expect(tabel.querySelector('tfoot')).toBeNull();
  });

  // Screen 5's breakdown looks as wireframe 05, without a header row (owner, 11 December 2026).
  it('can keep its column headers for screen readers only', async () => {
    const { container } = render(
      <Tabel
        caption="Opbouw van het verwachte saldo"
        kolommen={['Onderdeel', 'Bedrag']}
        rijen={[{ sleutel: 'a', kop: 'Heffingskortingen', cellen: ['− € 1.466,12'] }]}
        getallen
        kopVerborgen
      />
    );

    const tabel = screen.getByRole('table', { name: 'Opbouw van het verwachte saldo' });
    const koppen = within(tabel).getAllByRole('columnheader');
    expect(koppen.map((th) => th.textContent)).toEqual(['Onderdeel', 'Bedrag']);
    for (const kop of koppen) {
      expect(kop.tagName).toBe('TH');
      expect(kop).toHaveAttribute('scope', 'col');
      expect(kop).toBeVisible();
      expect(kop.querySelector('span')?.className).toMatch(/verborgen/);
    }
    expect(tabel.querySelector('thead')?.className).toMatch(/kopVerborgen/);
    await expectNoAxeViolations(container);
  });

  // Screen 6b's parameter table: only the column of amounts and percentages is right-aligned
  // (plan, Part 5 final review: per-column alignment in Task 30).
  it('right-aligns only the columns it names as numbers', async () => {
    const { container } = render(
      <Tabel
        caption="Gebruikte bedragen en percentages"
        kolommen={['Parameter', 'Waarde', 'Bron', 'Status']}
        rijen={[
          {
            sleutel: 'tarief',
            kop: 'Tarief tweede schijf',
            cellen: ['37,56%', 'Belastingdienst', 'Uit het ontwerp'],
          },
        ]}
        getallen={[1]}
      />
    );

    const tabel = screen.getByRole('table', { name: 'Gebruikte bedragen en percentages' });
    const koppen = within(tabel).getAllByRole('columnheader');
    expect(koppen.map((kop) => /getal/.test(kop.className))).toEqual([false, true, false, false]);
    const cellen = within(tabel).getAllByRole('cell');
    expect(cellen.map((cel) => /getal/.test(cel.className))).toEqual([true, false, false]);
    await expectNoAxeViolations(container);
  });

  it('aligns no column as a number without getallen', () => {
    render(
      <Tabel
        caption="Toegepaste regels"
        kolommen={['Regel', 'Uitkomst']}
        rijen={[{ sleutel: 'F01', kop: 'F01', cellen: ['U valt binnen de berekening.'] }]}
      />
    );

    for (const cel of screen.getAllByRole('cell')) expect(cel.className).not.toMatch(/getal/);
    for (const kop of screen.getAllByRole('columnheader')) {
      expect(kop.className).not.toMatch(/getal/);
    }
  });

  it('shows its column headers by default', () => {
    render(<Tabel caption="Inkomen per bron" kolommen={['Bron']} rijen={[]} />);

    const kop = screen.getByRole('columnheader', { name: 'Bron' });
    expect(kop.querySelector('span')).toBeNull();
    expect(kop.closest('thead')?.className ?? '').toBe('');
  });
});

describe('Voortgang', () => {
  it('renders a meter with value and max, and the amount as text', async () => {
    const { container } = render(
      <Voortgang label="Al ontvangen (tot en met 31 augustus 2026)" waarde={38000} max={55000} />
    );

    const meter = screen.getByLabelText('Al ontvangen (tot en met 31 augustus 2026)');
    expect(meter.tagName).toBe('METER');
    expect(meter).toHaveAttribute('value', '38000');
    expect(meter).toHaveAttribute('max', '55000');
    expect(screen.getByText(euro('38.000'))).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});

describe('Toelichting', () => {
  it('is a button that shows and hides its text, with aria-expanded and aria-controls', async () => {
    const gebruiker = userEvent.setup();
    const { container } = render(
      <Toelichting knop="Wat is het verzamelinkomen?">
        <p>Uitleg</p>
      </Toelichting>
    );

    const knop = screen.getByRole('button', { name: 'Wat is het verzamelinkomen?' });
    expect(knop).toHaveAttribute('aria-expanded', 'false');
    const paneel = document.getElementById(knop.getAttribute('aria-controls')!);
    expect(paneel).toContainElement(screen.getByText('Uitleg'));
    expect(screen.getByText('Uitleg')).not.toBeVisible();
    await expectNoAxeViolations(container);

    await gebruiker.click(knop);
    expect(knop).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Uitleg')).toBeVisible();
    await expectNoAxeViolations(container);

    await gebruiker.keyboard('{Enter}');
    expect(knop).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('Melding', () => {
  it.each([
    ['info', 'utrecht-alert--info', null],
    ['waarschuwing', 'utrecht-alert--warning', null],
    ['fout', 'utrecht-alert--error', 'alert'],
  ] as const)(
    'shows a %s box with LUX classes, announced only for an error',
    async (type, klasse, rol) => {
      const { container } = render(
        <Melding type={type}>
          <p>Tekst</p>
        </Melding>
      );

      const doos = container.firstElementChild!;
      expect(doos).toHaveClass('utrecht-alert', klasse);
      expect(doos.querySelector('svg')).not.toBeNull();
      expect(screen.queryByRole('alert')).toBe(rol ? screen.getByRole(rol) : null);
      await expectNoAxeViolations(container);
    }
  );

  it('is no live region of its own inside one that announces it', async () => {
    const { container } = render(
      <div aria-live="polite">
        <Melding type="fout" binnenLiveRegio>
          Kapot
        </Melding>
      </div>
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Kapot')).toBeInTheDocument();
    expect(container.querySelector('.utrecht-alert--error')).not.toBeNull();
    await expectNoAxeViolations(container);
  });

  it('marks a warning with another icon than an info box', () => {
    const { container } = render(<Melding type="waarschuwing">Let op</Melding>);
    const { container: info } = render(<Melding type="info">Goed om te weten</Melding>);

    expect(container.querySelector('svg')?.innerHTML).not.toBe(
      info.querySelector('svg')?.innerHTML
    );
  });
});

describe('ActieKaart', () => {
  it('shows the title as the heading and the text, without a link when it has none', async () => {
    const { container } = renderMetRouter(
      <ActieKaart
        titel="Vraag de Belastingdienst om advies"
        tekst="De Belastingdienst kan u vertellen wat voor u geldt."
      />
    );

    const kaart = await screen.findByRole('region', { name: 'Vraag de Belastingdienst om advies' });
    expect(
      within(kaart).getByText('De Belastingdienst kan u vertellen wat voor u geldt.')
    ).toBeVisible();
    expect(within(kaart).queryByRole('link')).toBeNull();
    await expectNoAxeViolations(container);
  });

  it('can head its title one level lower, under a heading of the page', () => {
    renderMetRouter(<ActieKaart titel="Bereken later opnieuw" tekst="Tekst" kopniveau={3} />);

    expect(screen.getByRole('heading', { level: 3, name: 'Bereken later opnieuw' })).toBeVisible();
  });

  it('links to a page of this site through the router, unmarked', async () => {
    const { container } = renderMetRouter(
      <ActieKaart titel="Titel" tekst="Tekst" linkTekst="Terug naar het begin" href="/" />
    );

    const link = await screen.findByRole('link', { name: 'Terug naar het begin' });
    expect(link).toHaveAttribute('href', '/');
    expect(link).not.toHaveAttribute('target');
    expect(link.querySelector('svg')).toBeNull();
    await expectNoAxeViolations(container);
  });

  // Task 30 review M4: an external link says so, in its name and with an icon.
  it('marks a link to an external page as external, in the same tab', async () => {
    const { container } = renderMetRouter(
      <ActieKaart
        titel="Titel"
        tekst="Tekst"
        linkTekst="Naar de Belastingdienst"
        href="https://www.belastingdienst.nl/"
      />
    );

    const link = await screen.findByRole('link', {
      // A no-break space joins the icon to the last word (Task 32 review M3).
      name: 'Naar de Belastingdienst\u00a0(externe website)',
    });
    expect(link).toHaveAttribute('href', 'https://www.belastingdienst.nl/');
    expect(link).not.toHaveAttribute('target');
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await expectNoAxeViolations(container);
  });
});

describe('ExterneLink', () => {
  it('names the link with its text and the external marker, the marker for screen readers only', async () => {
    const { container } = render(
      <ExterneLink href="https://www.belastingdienst.nl/">Belastingdienst, Box 1</ExterneLink>
    );

    const link = screen.getByRole('link', {
      name: 'Belastingdienst, Box 1\u00a0(externe website)',
    });
    expect(link).toHaveAttribute('href', 'https://www.belastingdienst.nl/');
    expect(within(link).getByText('(externe website)').className).toMatch(/verborgen/);
    await expectNoAxeViolations(container);
  });
});

describe('KnopLink', () => {
  it('is a link to a route that looks like a LUX button', async () => {
    const { container } = renderMetRouter(
      <>
        <KnopLink naar="/situatie">Start mijn overzicht</KnopLink>
        <KnopLink naar="/" soort="secundair">
          Terug naar het begin
        </KnopLink>
      </>
    );

    const primair = await screen.findByRole('link', { name: 'Start mijn overzicht' });
    expect(primair).toHaveAttribute('href', '/situatie');
    expect(primair).toHaveClass('utrecht-button', 'utrecht-button--primary-action');
    expect(screen.getByRole('link', { name: 'Terug naar het begin' })).toHaveClass(
      'utrecht-button--secondary-action'
    );
    await expectNoAxeViolations(container);
  });
});

describe('LoadState', () => {
  it('says the data is loading and marks itself busy', async () => {
    const { container } = render(<LoadState tekst="Gegevens laden…" />);

    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Gegevens laden…')).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('is plain text inside a live region that announces it', async () => {
    const { container } = render(
      <div aria-live="polite">
        <LoadState tekst="Gegevens laden…" binnenLiveRegio />
      </div>
    );
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText('Gegevens laden…')).not.toHaveAttribute('aria-busy');
    await expectNoAxeViolations(container);
  });
});

describe('ErrorState', () => {
  it('inside a live region that announces it: the texts and the retry, without an alert role', async () => {
    const user = userEvent.setup();
    const opnieuw = vi.fn();
    const { container } = render(
      <div aria-live="polite">
        <ErrorState
          titel="De berekening is nu niet beschikbaar"
          burgerActie="Probeer het over een paar minuten opnieuw."
          opnieuwTekst="Probeer opnieuw"
          onOpnieuw={opnieuw}
          binnenLiveRegio
        />
      </div>
    );

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('De berekening is nu niet beschikbaar')).toBeInTheDocument();
    expect(screen.getByText('Probeer het over een paar minuten opnieuw.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Probeer opnieuw' }));
    expect(opnieuw).toHaveBeenCalledOnce();
    await expectNoAxeViolations(container);
  });

  it("shows the API's title and burgerActie, and offers a retry", async () => {
    const user = userEvent.setup();
    const opnieuw = vi.fn();
    const { container } = render(
      <ErrorState
        titel="De berekening is nu niet beschikbaar"
        burgerActie="Probeer het over een paar minuten opnieuw."
        opnieuwTekst="Probeer opnieuw"
        onOpnieuw={opnieuw}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('De berekening is nu niet beschikbaar');
    expect(screen.getByText('Probeer het over een paar minuten opnieuw.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Probeer opnieuw' }));
    expect(opnieuw).toHaveBeenCalledOnce();
    await expectNoAxeViolations(container);
  });

  it('shows only the action without a title, when the H1 already carries it', async () => {
    const { container } = render(<ErrorState burgerActie="Probeer het later opnieuw." />);

    expect(screen.getByRole('alert')).toHaveTextContent(/^Probeer het later opnieuw\.$/);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});
