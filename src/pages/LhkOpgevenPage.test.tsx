// @vitest-environment jsdom
// Screen 3b, Loonheffingskorting opgeven (spec, "3b. Loonheffingskorting opgeven"; contract,
// getLoonheffingskorting and setLoonheffingskorting). The page loads the source's row from
// GET /loonheffingskorting/{bronId} for its name and current status, preselects that status, and
// PUTs the citizen's answer. A refused load shows the route's error screen with the API's title
// as the H1; a refused save shows the API's title and burgerActie in the summary.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import { LhkRij, Loonheffingskorting, Probleem } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample, contractExamples } from '../test/contractExamples';
import { renderPagina, verbodenFetch } from '../test/render';
import {
  lhkOpgevenAction,
  lhkOpgevenLoader,
  lhkOpgevenOpnieuwLaden,
  LhkOpgevenPage,
} from './LhkOpgevenPage';
import { RouteFout } from './RouteFout';

const een = contractExamples('getLoonheffingskorting', 200);
const svb = LhkRij.parse(een.svb);
const recycleSteel = LhkRij.parse(een['recycle-steel-onbekend']);
// A row the citizen gave: the lijfrente of the list's `bram` example (the same schema, LhkRij).
const lijfrente = Loonheffingskorting.parse(
  contractExamples('listLoonheffingskorting', 200).bram
).rijen.find((r) => r.herkomst === 'BURGER');
if (!lijfrente) throw new Error('The bram example has no row given by the citizen');
const RIJEN = [svb, recycleSteel, lijfrente];

const opgeslagen = LhkRij.parse(contractExample('setLoonheffingskorting', 200));
const onleesbaar = Probleem.parse(contractExample('setLoonheffingskorting', 400));
const nietGevonden = Probleem.parse(contractExample('getLoonheffingskorting', 404));

const VRAAG = 'Wordt bij Recycle Steel BV loonheffingskorting toegepast?';
const HINT =
  'U vindt dit op uw uitkeringsspecificatie, of u kunt het vragen aan Recycle Steel BV. Wat u hier invult, telt in de berekening als door u opgegeven.';

type Zet = (bronId: string, status: string) => Promise<LhkRij>;

// The API as the loader sees it: the row for a known id, its 404 problem otherwise.
const lees = (bronId: string) => {
  const rij = RIJEN.find((r) => r.bronId === bronId);
  return rij ? Promise.resolve(rij) : Promise.reject(new ApiError(nietGevonden));
};

const toon = (bronId: string, { zet }: { zet?: Zet } = {}) =>
  renderPagina({
    patroon: '/loonheffingskorting/:bronId',
    pad: `/loonheffingskorting/${bronId}`,
    loader: () => lhkOpgevenLoader(bronId, lees),
    action: async ({ request }) =>
      lhkOpgevenAction(
        bronId,
        await request.formData(),
        zet ?? (() => Promise.resolve(opgeslagen))
      ),
    shouldRevalidate: lhkOpgevenOpnieuwLaden,
    errorElement: <RouteFout />,
    element: <LhkOpgevenPage />,
  });

const weigert = (probleem: Probleem) => vi.fn<Zet>(() => Promise.reject(new ApiError(probleem)));

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LhkOpgevenPage', () => {
  it('names the payer from the API in the H1, the question and the hint, without a step', async () => {
    toon('b-p4tz');

    const kop = await screen.findByRole('heading', {
      level: 1,
      name: 'Loonheffingskorting bij Recycle Steel BV',
    });
    await waitFor(() => expect(kop).toHaveFocus());
    expect(screen.queryByText(/^Stap /)).toBeNull();
    const groep = screen.getByRole('group', { name: VRAAG });
    expect(
      within(groep)
        .getAllByRole('radio')
        .map((radio) => [radio.getAttribute('value'), radio.getAttribute('name')])
    ).toEqual([
      ['JA', 'status'],
      ['NEE', 'status'],
      ['ONBEKEND', 'status'],
    ]);
    expect(within(groep).getByLabelText('Ja')).toBeInTheDocument();
    expect(within(groep).getByLabelText('Nee')).toBeInTheDocument();
    expect(screen.getByText(HINT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Opslaan' })).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('link', { name: 'Annuleren' })).toHaveAttribute(
      'href',
      '/loonheffingskorting'
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await expectNoAxeViolations(document.body);
  });

  it('preselects the current status: Weet ik niet for ONBEKEND', async () => {
    toon('b-p4tz');

    const groep = await screen.findByRole('group', { name: VRAAG });
    expect(within(groep).getByLabelText('Weet ik niet')).toBeChecked();
    expect(within(groep).getByLabelText('Ja')).not.toBeChecked();
    expect(within(groep).getByLabelText('Nee')).not.toBeChecked();
  });

  it('preselects Ja for a source that delivered JA', async () => {
    toon('b-3k9q');
    const groep = await screen.findByRole('group', {
      name: 'Wordt bij SVB loonheffingskorting toegepast?',
    });
    expect(within(groep).getByLabelText('Ja')).toBeChecked();
  });

  it('preselects Nee for a source the citizen set to NEE', async () => {
    toon(lijfrente.bronId);
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Loonheffingskorting bij Verzekeraar Zekerheid',
      })
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Nee')).toBeChecked();
  });

  it('Opslaan puts the chosen status and returns to /loonheffingskorting', async () => {
    const user = userEvent.setup();
    const zet = vi.fn<Zet>(() => Promise.resolve(opgeslagen));
    const router = toon('b-p4tz', { zet });
    await screen.findByRole('group', { name: VRAAG });

    await user.click(screen.getByLabelText('Nee'));
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/loonheffingskorting'));
    expect(zet).toHaveBeenCalledWith('b-p4tz', 'NEE');
  });

  it("shows a refused save's title and burgerActie in the summary, and keeps the choice", async () => {
    const user = userEvent.setup();
    const router = toon('b-p4tz', { zet: weigert(onleesbaar) });
    const groep = await screen.findByRole('group', { name: VRAAG });

    await user.click(within(groep).getByLabelText('Ja'));
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    const samenvatting = await screen.findByRole('alert');
    await waitFor(() => expect(samenvatting.closest('[tabindex="-1"]')).toHaveFocus());
    expect(samenvatting).toHaveTextContent(onleesbaar.title);
    expect(samenvatting).toHaveTextContent(onleesbaar.burgerActie);
    expect(within(samenvatting).queryAllByRole('link')).toHaveLength(0);
    expect(screen.getByRole('group', { name: VRAAG })).not.toHaveAccessibleDescription();
    expect(within(groep).getByLabelText('Ja')).toBeChecked();
    expect(router.state.location.pathname).toBe('/loonheffingskorting/b-p4tz');
    await expectNoAxeViolations(document.body);
  });

  it("shows the API's 404 for the source in the summary when saving", async () => {
    const user = userEvent.setup();
    const router = toon('b-p4tz', { zet: weigert(nietGevonden) });
    await screen.findByRole('group', { name: VRAAG });

    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    const samenvatting = await screen.findByRole('alert');
    expect(samenvatting).toHaveTextContent('Niet gevonden');
    expect(samenvatting).toHaveTextContent('Ga terug en probeer het opnieuw.');
    expect(router.state.location.pathname).toBe('/loonheffingskorting/b-p4tz');
    await expectNoAxeViolations(document.body);
  });

  it("shows the API's 404 title as the H1 for a source it does not know", async () => {
    toon('b-zzzz');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Niet gevonden' })
    ).toBeInTheDocument();
    expect(screen.getByText('Ga terug en probeer het opnieuw.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Probeer opnieuw' })).toBeInTheDocument();
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await expectNoAxeViolations(document.body);
  });
});
