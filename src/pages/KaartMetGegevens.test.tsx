// @vitest-environment jsdom
// The loading pattern of every screen (spec, "Shared states"; owner's decision of 10 December
// 2026): the step and the H1 at once, each card loading, filled or failed on its own, and focus on
// the H1 only once. A demo page stands in for the screens of Part 6.
import { LuxParagraph } from '@lux-design-system/components-react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLoaderData } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { ContentCard } from '../components/ContentCard';
import { PageTitle } from '../components/PageTitle';
import { expectNoAxeViolations } from '../test/axe';
import { mislukteGegevens, renderPagina, verbodenFetch, wachtendeGegevens } from '../test/render';
import { KaartMetGegevens, uitgesteld } from './KaartMetGegevens';
import { stapVan } from './stappen';

type Demo = { bedrag: string };

function DemoPagina() {
  const { prognose } = useLoaderData<{ prognose: Promise<Demo> }>();
  return (
    <>
      <PageTitle titel="Uw belastingprognose" stap={stapVan('/prognose')} />
      <KaartMetGegevens gegevens={prognose} titel="Uw prognose">
        {(data) => (
          <ContentCard titel="Uw prognose">
            <LuxParagraph>{data.bedrag}</LuxParagraph>
          </ContentCard>
        )}
      </KaartMetGegevens>
    </>
  );
}

const toon = (data: unknown, opties: { eersteLading?: boolean } = {}) =>
  renderPagina({
    patroon: '/prognose',
    pad: '/prognose',
    data,
    element: <DemoPagina />,
    ...opties,
  });

const operatonWeg = new ApiError({
  status: 503,
  title: 'De berekening is nu niet beschikbaar',
  burgerActie: 'Probeer het over een paar minuten opnieuw.',
});

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('uitgesteld', () => {
  it('returns the call itself, so the card still gets its failure, and marks it handled', async () => {
    const fout = new Error('kapot');
    const onafgehandeld = vi.fn();
    process.on('unhandledRejection', onafgehandeld);
    try {
      const belofte = Promise.reject(fout);
      expect(uitgesteld(belofte)).toBe(belofte);
      // Let Node report unhandled rejections, if any.
      await new Promise((klaar) => setTimeout(klaar, 0));
      expect(onafgehandeld).not.toHaveBeenCalled();
      await expect(belofte).rejects.toBe(fout);
    } finally {
      process.off('unhandledRejection', onafgehandeld);
    }
  });
});

describe('KaartMetGegevens', () => {
  it('shows the step and the H1 at once, with focus, and the card loading', async () => {
    toon({ prognose: wachtendeGegevens<Demo>().promise });

    const kop = await screen.findByRole('heading', { level: 1, name: 'Uw belastingprognose' });
    // The H1 takes focus in an effect after it renders; under a parallel run the heading can be
    // found before that effect has run, so wait for the focus rather than assume it.
    await waitFor(() => expect(kop).toHaveFocus());
    expect(screen.getByText('Stap 5 van 8: Belastingprognose')).toBeInTheDocument();

    const kaart = screen.getByRole('region', { name: 'Uw prognose' });
    const laden = within(kaart).getByRole('status');
    expect(laden).toHaveTextContent('Gegevens laden…');
    expect(laden).toHaveAttribute('aria-busy', 'true');
    await expectNoAxeViolations(document.body);
  });

  it('fills the card when the data arrives, and leaves focus on the H1', async () => {
    const gegevens = wachtendeGegevens<Demo>();
    toon({ prognose: gegevens.promise });
    const kop = await screen.findByRole('heading', { level: 1, name: 'Uw belastingprognose' });
    await waitFor(() => expect(kop).toHaveFocus());

    await act(async () => {
      gegevens.resolve({ bedrag: '€ 10.635,49' });
      await gegevens.promise;
    });

    const bedrag = await screen.findByText('€ 10.635,49');
    expect(screen.getByRole('region', { name: 'Uw prognose' })).toContainElement(bedrag);
    expect(screen.queryByText('Gegevens laden…')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toBe(kop);
    expect(kop).toHaveFocus();
    await expectNoAxeViolations(document.body);
  });

  it("shows the API's title and burgerActie in the card, under the page's own H1", async () => {
    toon({ prognose: mislukteGegevens(operatonWeg) });

    // Found again once settled: the loading card is another element.
    const melding = await screen.findByRole('alert');
    const kaart = screen.getByRole('region', { name: 'Uw prognose' });
    expect(kaart).toContainElement(melding);
    expect(melding).toHaveTextContent('De berekening is nu niet beschikbaar');
    expect(within(kaart).getByText('Probeer het over een paar minuten opnieuw.')).toBeVisible();
    expect(within(kaart).getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    const kop = screen.getByRole('heading', { level: 1, name: 'Uw belastingprognose' });
    expect(kop).toHaveFocus();
    expect(screen.getByText('Stap 5 van 8: Belastingprognose')).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });

  it('shows the general texts for an error that is not an API problem', async () => {
    toon({ prognose: mislukteGegevens(new Error('kapot')) });

    const melding = await screen.findByRole('alert');
    const kaart = screen.getByRole('region', { name: 'Uw prognose' });
    expect(kaart).toContainElement(melding);
    expect(melding).toHaveTextContent('Er ging iets mis');
    expect(within(kaart).getByText('Probeer het later opnieuw.')).toBeInTheDocument();
    expect(screen.queryByText('kapot')).not.toBeInTheDocument();
  });

  it('loads again on "Probeer opnieuw" and fills the card', async () => {
    const user = userEvent.setup();
    const loader = vi
      .fn<() => { prognose: Promise<Demo> }>()
      .mockImplementationOnce(() => ({ prognose: mislukteGegevens(operatonWeg) }))
      .mockImplementation(() => ({ prognose: Promise.resolve({ bedrag: '€ 10.635,49' }) }));
    renderPagina({ patroon: '/prognose', pad: '/prognose', loader, element: <DemoPagina /> });

    await user.click(await screen.findByRole('button', { name: 'Probeer opnieuw' }));

    expect(await screen.findByText('€ 10.635,49')).toBeInTheDocument();
    expect(loader).toHaveBeenCalledTimes(2);
  });

  // React Router updates in a transition, which would keep the old card on screen until the new
  // data arrives; the loading card must show instead.
  it('shows the loading card after "Probeer opnieuw", then the data, with focus at its start', async () => {
    const user = userEvent.setup();
    const tweede = wachtendeGegevens<Demo>();
    const loader = vi
      .fn<() => { prognose: Promise<Demo> }>()
      .mockImplementationOnce(() => ({ prognose: mislukteGegevens(operatonWeg) }))
      .mockImplementation(() => ({ prognose: tweede.promise }));
    renderPagina({ patroon: '/prognose', pad: '/prognose', loader, element: <DemoPagina /> });

    await user.click(await screen.findByRole('button', { name: 'Probeer opnieuw' }));

    expect(await screen.findByText('Gegevens laden…')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // The button is gone; focus goes to the card's heading, not to the body. The focus comes from an
    // effect in the loading card; under a parallel run the text can be found before that effect has
    // run, so wait for the focus rather than assume it.
    const kaartKop = screen.getByRole('heading', { level: 2, name: 'Uw prognose' });
    await waitFor(() => expect(kaartKop).toHaveFocus());

    await act(async () => {
      tweede.resolve({ bedrag: '€ 10.635,49' });
      await tweede.promise;
    });

    // Once restored, focus is on the start of the content: the next thing read is its first line.
    const bedrag = await screen.findByText('€ 10.635,49');
    // The focus comes from an effect in the restored content; under a parallel run the amount can
    // be found before that effect has run, so wait for the focus rather than assume it.
    const inhoud = await waitFor(() => {
      const actief = document.activeElement as HTMLElement;
      expect(actief.firstElementChild).toBe(screen.getByRole('region', { name: 'Uw prognose' }));
      return actief;
    });
    expect(inhoud).not.toBe(document.body);
    expect(inhoud).toHaveAttribute('tabindex', '-1');
    expect(inhoud).toContainElement(bedrag);
    await expectNoAxeViolations(document.body);
  });

  it('shows the loading card, never the old data, when the search changes (a GET form)', async () => {
    const tweede = wachtendeGegevens<Demo>();
    const loader = vi
      .fn<() => { prognose: Promise<Demo> }>()
      .mockImplementationOnce(() => ({ prognose: Promise.resolve({ bedrag: '€ 519,88' }) }))
      .mockImplementation(() => ({ prognose: tweede.promise }));
    const router = renderPagina({
      patroon: '/prognose',
      pad: '/prognose',
      loader,
      element: <DemoPagina />,
    });
    expect(await screen.findByText('€ 519,88')).toBeInTheDocument();

    await act(() => router.navigate('/prognose?instantie=b-2'));

    expect(screen.getByText('Gegevens laden…')).toBeInTheDocument();
    expect(screen.queryByText('€ 519,88')).not.toBeInTheDocument();

    await act(async () => {
      tweede.resolve({ bedrag: '€ 8.555,97' });
      await tweede.promise;
    });
    expect(await screen.findByText('€ 8.555,97')).toBeInTheDocument();
  });

  it('shows the loading card again when the start is loaded again (Opnieuw beginnen on /)', async () => {
    const tweede = wachtendeGegevens<Demo>();
    const loader = vi
      .fn<() => { prognose: Promise<Demo> }>()
      .mockImplementationOnce(() => ({ prognose: Promise.resolve({ bedrag: '€ 519,88' }) }))
      .mockImplementation(() => ({ prognose: tweede.promise }));
    const router = renderPagina({ patroon: '/', pad: '/', loader, element: <DemoPagina /> });
    expect(await screen.findByText('€ 519,88')).toBeInTheDocument();

    await act(() => router.navigate('/'));

    expect(loader).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Gegevens laden…')).toBeInTheDocument();
    expect(screen.queryByText('€ 519,88')).not.toBeInTheDocument();
  });

  it('does not take focus on the first load of the document', async () => {
    toon({ prognose: wachtendeGegevens<Demo>().promise }, { eersteLading: true });

    const kop = await screen.findByRole('heading', { level: 1, name: 'Uw belastingprognose' });
    // The title is set in the same effect that would move focus: once it is there, the effect has
    // run, so the focus check below is not vacuous.
    await waitFor(() =>
      expect(document.title).toBe('Uw belastingprognose - Persoonlijke Assistent')
    );
    expect(kop).not.toHaveFocus();
  });

  it('inside a card the page shows: no card of its own, one live region for every state', async () => {
    const Binnen = () => {
      const { prognose } = useLoaderData<{ prognose: Promise<Demo> }>();
      return (
        <ContentCard titel="B">
          <KaartMetGegevens gegevens={prognose} titel="Uw prognose" inKaart>
            {(data) => <LuxParagraph>{data.bedrag}</LuxParagraph>}
          </KaartMetGegevens>
        </ContentCard>
      );
    };
    const gegevens = wachtendeGegevens<Demo>();
    renderPagina({
      patroon: '/prognose',
      pad: '/prognose',
      data: { prognose: gegevens.promise },
      element: <Binnen />,
    });

    // Live regions: `aria-live` or an implicitly live role (status, alert).
    const live = () =>
      Array.from(
        document.querySelectorAll('main [aria-live], main [role="status"], main [role="alert"]')
      );
    const kaart = await screen.findByRole('region', { name: 'B' });
    const [regio] = live();
    expect(live()).toHaveLength(1);
    expect(regio).toHaveAttribute('aria-live', 'polite');
    expect(regio).toHaveTextContent('Gegevens laden…');
    expect(kaart).toContainElement(regio as HTMLElement);
    expect(screen.getAllByRole('region')).toEqual([kaart]);

    await act(async () => {
      gegevens.reject(operatonWeg);
      await gegevens.promise.catch(() => {});
    });
    // The same region, kept while its content changed, now holds the error.
    await waitFor(() => expect(regio).toHaveTextContent(operatonWeg.title));
    expect(live()).toEqual([regio]);
    expect(within(kaart).getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.getAllByRole('region')).toEqual([kaart]);
    await expectNoAxeViolations(document.body);
  });
  it('shows no Probeer opnieuw when kanOpnieuw says retrying cannot help, and does for others', async () => {
    const nietGevonden = new ApiError({
      status: 404,
      title: 'Niet gevonden',
      burgerActie: 'Ga terug en probeer het opnieuw.',
    });
    const kanOpnieuw = vi.fn((fout: unknown) => !(fout instanceof ApiError && fout.status === 404));
    const Pagina = () => {
      const { prognose } = useLoaderData<{ prognose: Promise<Demo> }>();
      return (
        <KaartMetGegevens gegevens={prognose} titel="Uw prognose" kanOpnieuw={kanOpnieuw}>
          {(data) => <LuxParagraph>{data.bedrag}</LuxParagraph>}
        </KaartMetGegevens>
      );
    };
    renderPagina({
      patroon: '/prognose',
      pad: '/prognose',
      data: { prognose: mislukteGegevens(nietGevonden) },
      element: <Pagina />,
    });

    // The error card replaces the loading card: find it by its alert.
    const melding = await screen.findByRole('alert');
    const kaart = screen.getByRole('region', { name: 'Uw prognose' });
    expect(kaart).toContainElement(melding);
    expect(melding).toHaveTextContent('Niet gevonden');
    expect(within(kaart).getByText('Ga terug en probeer het opnieuw.')).toBeInTheDocument();
    expect(within(kaart).queryByRole('button', { name: 'Probeer opnieuw' })).toBeNull();
    expect(kanOpnieuw).toHaveBeenCalledWith(nietGevonden);
    await expectNoAxeViolations(document.body);
  });

  it('keeps Probeer opnieuw when kanOpnieuw allows it', async () => {
    const Pagina = () => {
      const { prognose } = useLoaderData<{ prognose: Promise<Demo> }>();
      return (
        <KaartMetGegevens gegevens={prognose} titel="Uw prognose" kanOpnieuw={() => true}>
          {(data) => <LuxParagraph>{data.bedrag}</LuxParagraph>}
        </KaartMetGegevens>
      );
    };
    renderPagina({
      patroon: '/prognose',
      pad: '/prognose',
      data: { prognose: mislukteGegevens(operatonWeg) },
      element: <Pagina />,
    });

    expect(await screen.findByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });
});
