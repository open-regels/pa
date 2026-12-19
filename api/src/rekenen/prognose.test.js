import { describe, expect, it, vi } from 'vitest';

import { compileSchema, contract } from '../../test/contract.js';
import { testTeksten, voorbeeldUitkomst } from '../../test/uitkomst.js';
import { OperatonError, createOperatonClient } from '../operaton/client.js';
import { createRegelversies } from '../regels/regelversies.js';
import { verzamelGegevens } from '../sources/gegevens.js';
import { berekenPrognose } from './prognose.js';

const METABO = 'b-7m2x';
const RECYCLE = 'b-p4tz';
const REGELVERSIE = {
  nummer: '2026.2',
  huidig: true,
  fictief: false,
  versie: 3,
  definitieId: 'pa_prognose_2026:3:4c2e9a71',
};

const leegSandbox = () => ({ lijfrentes: [], compleetBevestigd: false, lhkAntwoorden: {} });
const gegevens = (scenario = 'bram') => verzamelGegevens(scenario, leegSandbox());

/** A client double: records the variables it gets and answers the example result. */
const nepClient = (uitkomst = voorbeeldUitkomst(), regelversie = REGELVERSIE) => ({
  evaluatePrognose: vi.fn(async () => ({ uitkomst, regelversie })),
});

const deps = (overrides = {}) => ({
  client: nepClient(),
  teksten: testTeksten,
  nu: () => '2026-12-10T10:30:00+01:00',
  ...overrides,
});

const validate = compileSchema(contract.components.schemas.Spoor);

describe('berekenPrognose', () => {
  it('returns the decision result unchanged', async () => {
    const uitkomst = voorbeeldUitkomst();
    const resultaat = await berekenPrognose(
      await gegevens(),
      {},
      deps({ client: nepClient(uitkomst) })
    );
    expect(resultaat.uitkomst).toBe(uitkomst);
  });

  it('puts input, rule version, parameter set, intermediate results and status in the trace', async () => {
    const uitkomst = voorbeeldUitkomst();
    const { spoor } = await berekenPrognose(
      await gegevens(),
      {},
      deps({ client: nepClient(uitkomst) })
    );

    expect(validate(spoor), JSON.stringify(validate.errors, null, 2)).toBe(true);
    expect(spoor.invoer.length).toBeGreaterThan(0);
    expect(spoor.invoer.find((i) => i.gegeven === 'D11' && i.bronId === METABO).waarde).toBe(13850);
    expect(spoor.regelversie).toEqual({ beslissing: 'pa_prognose_2026', ...REGELVERSIE });
    expect(spoor.parameterset).toMatchObject({
      id: uitkomst.parameters.id,
      bevestigd: uitkomst.parameters.bevestigd,
    });
    expect(spoor.parameterset.waarden.map((w) => w.waarde)).toEqual(
      uitkomst.parameters.waarden.map((w) => w.waarde)
    );
    expect(spoor.tussenresultaten).toHaveLength(12);
    expect(spoor.status.code).toBe(uitkomst.F12.status);
    expect(spoor.berekendOp).toBe('2026-12-10T10:30:00+01:00');
  });

  it('sends the gathered data as variables, a missing value as null', async () => {
    const client = nepClient();
    await berekenPrognose(await gegevens('lh-ontbreekt'), {}, deps({ client }));
    const [variabelen] = client.evaluatePrognose.mock.calls[0];
    const bronnen = JSON.parse(variabelen.bronnen.value);
    expect(bronnen.find((b) => b.bronId === METABO).ingehoudenLh).toBeNull();
    expect(bronnen.every((b) => !('naam' in b) && !('uitvoerder' in b))).toBe(true);
  });

  it('passes the chosen scenario B instance to the decision', async () => {
    const client = nepClient();
    await berekenPrognose(await gegevens(), { instantie: RECYCLE }, deps({ client }));
    const [variabelen] = client.evaluatePrognose.mock.calls[0];
    expect(JSON.parse(variabelen.context.value).scenarioBInstantie).toBe(RECYCLE);
  });

  it('asks for the version with the number it is given, or for none in particular', async () => {
    const client = nepClient();
    await berekenPrognose(await gegevens(), { nummer: '2026.1' }, deps({ client }));
    await berekenPrognose(await gegevens(), {}, deps({ client }));
    expect(client.evaluatePrognose.mock.calls.map(([, opties]) => opties)).toEqual([
      { nummer: '2026.1' },
      { nummer: undefined },
    ]);
  });

  it('keeps berekendOp out of the id', async () => {
    const g = await gegevens();
    const eerder = await berekenPrognose(g, {}, deps({ nu: () => '2026-12-10T10:30:00+01:00' }));
    const later = await berekenPrognose(g, {}, deps({ nu: () => '2026-12-11T08:00:00+01:00' }));
    expect(later.spoor.berekendOp).not.toBe(eerder.spoor.berekendOp);
    expect(later.spoor.berekeningId).toBe(eerder.spoor.berekeningId);
  });

  it('gives another id for other inputs, another decision version or parameter set', async () => {
    const g = await gegevens();
    const basis = (await berekenPrognose(g, {}, deps())).spoor.berekeningId;

    const andereInvoer = await berekenPrognose(await gegevens('lh-ontbreekt'), {}, deps());
    expect(andereInvoer.spoor.berekeningId).not.toBe(basis);

    const nieuweVersie = nepClient(voorbeeldUitkomst(), { ...REGELVERSIE, versie: 4 });
    const andereVersie = await berekenPrognose(g, {}, deps({ client: nieuweVersie }));
    expect(andereVersie.spoor.berekeningId).not.toBe(basis);

    const anderNummer = nepClient(voorbeeldUitkomst(), { ...REGELVERSIE, nummer: '2026.1' });
    const anders = await berekenPrognose(g, {}, deps({ client: anderNummer }));
    expect(anders.spoor.berekeningId).not.toBe(basis);

    const andereSet = voorbeeldUitkomst();
    andereSet.parameters.id = '2026.1';
    const anderParameters = await berekenPrognose(g, {}, deps({ client: nepClient(andereSet) }));
    expect(anderParameters.spoor.berekeningId).not.toBe(basis);
  });

  it('lets an engine failure through', async () => {
    const client = nepClient();
    client.evaluatePrognose.mockRejectedValue(new Error('Operaton down'));
    await expect(berekenPrognose(await gegevens(), {}, deps({ client }))).rejects.toThrow(
      'Operaton down'
    );
  });

  it('fails, without evaluating, when the decision version cannot be read', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 503 }));
    const client = createOperatonClient(
      { baseUrl: 'http://localhost:8081/engine-rest', fetch },
      { regelversies: createRegelversies({ env: {}, lokaal: true }) }
    );
    await expect(berekenPrognose(await gegevens(), {}, deps({ client }))).rejects.toBeInstanceOf(
      OperatonError
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toMatch(/\/decision-definition\?key=pa_prognose_2026&/);
  });

  it('puts the version that computed the result in the trace', async () => {
    const client = nepClient(voorbeeldUitkomst(), {
      ...REGELVERSIE,
      versie: 7,
      definitieId: 'pa:7:x',
    });
    const { spoor } = await berekenPrognose(await gegevens(), {}, deps({ client }));
    expect(spoor.regelversie).toEqual({
      beslissing: 'pa_prognose_2026',
      nummer: '2026.2',
      huidig: true,
      fictief: false,
      versie: 7,
      definitieId: 'pa:7:x',
    });
  });

  it('uses the Dutch clock when none is given', async () => {
    const { nu, ...zonderKlok } = deps();
    expect(nu).toBeDefined();
    const { spoor } = await berekenPrognose(await gegevens(), {}, zonderKlok);
    expect(spoor.berekendOp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+0[12]:00$/);
  });
});
