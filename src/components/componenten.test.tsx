// @vitest-environment jsdom
// The shared UI components: each renders from its props alone (fetch fails the test), takes
// its text as props, and has no axe violations.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { expectNoAxeViolations } from '../test/axe';
import { renderMetRouter, verbodenFetch } from '../test/render';
import { BronKaart } from './BronKaart';
import { ContentCard } from './ContentCard';
import { DataList } from './DataList';
import { ErrorState } from './ErrorState';
import { KnopLink } from './KnopLink';
import { LoadState } from './LoadState';
import { Melding } from './Melding';
import { PageTitle } from './PageTitle';
import { StapIndicator } from './StapIndicator';
import { StatusLabel, toonVan } from './StatusLabel';
import { Tabel } from './Tabel';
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
    expect(kop).toHaveFocus();
    // No VITE_SITE_URL in tests: no marker.
    expect(document.title).toBe('Uw belastingprognose - Persoonlijke Assistent');
    await expectNoAxeViolations(container);
  });

  // The skip link stays first in the tab order when the document is opened (spec, "The shell").
  it('leaves focus alone on the first load of the document', async () => {
    renderMetRouter(<PageTitle titel="Uw belastingprognose" />, '/', { eersteLading: true });

    const kop = await screen.findByRole('heading', { level: 1, name: 'Uw belastingprognose' });
    expect(kop).not.toHaveFocus();
    expect(document.title).toBe('Uw belastingprognose - Persoonlijke Assistent');
  });

  it.each([
    ['https://acc.pa.open-regels.nl', 'Uw belastingprognose - ACC - Persoonlijke Assistent'],
    ['https://pa.open-regels.nl', 'Uw belastingprognose - Persoonlijke Assistent'],
  ])('takes the marker from the build for %s', async (url, titel) => {
    vi.stubEnv('VITE_SITE_URL', url);

    renderMetRouter(<PageTitle titel="Uw belastingprognose" />);

    await screen.findByRole('heading', { level: 1 });
    expect(document.title).toBe(titel);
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

  it('leaves out a row whose value the API did not send', () => {
    const { container } = render(
      <DataList
        items={[
          { label: 'Fiscale partner', waarde: undefined },
          { label: 'Geboortedatum', waarde: '12 mei 1958' },
        ]}
      />
    );

    expect([...container.querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([
      'Geboortedatum',
    ]);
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

  it('marks a warning with another icon than an info box', () => {
    const { container } = render(<Melding type="waarschuwing">Let op</Melding>);
    const { container: info } = render(<Melding type="info">Goed om te weten</Melding>);

    expect(container.querySelector('svg')?.innerHTML).not.toBe(
      info.querySelector('svg')?.innerHTML
    );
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
});

describe('ErrorState', () => {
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
