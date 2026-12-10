// Every code and action the decision model can emit has its text in teksten.js (Part 4 final
// review M4). Read statically from dmn/pa_prognose_2026.dmn, so a code added to the model alone
// fails here instead of answering 503 at run time. No engine needed: runs with `npm run test:api`.
import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import { ACTIES, ONTBREKEND, PARAMETERS, PROGNOSE, REDENEN } from '../src/mock/teksten.js';

const MODEL = readFileSync(new URL('../../dmn/pa_prognose_2026.dmn', import.meta.url), 'utf8');

/** The FEEL text of one decision of the model. */
function beslissing(xml, id) {
  const gevonden = xml.match(new RegExp(`<decision id="${id}"[\\s\\S]*?<text>([\\s\\S]*?)</text>`));
  if (!gevonden) throw new Error(`The model has no decision ${id}`);
  return gevonden[1];
}

const alle = (tekst, patroon) => [...new Set([...tekst.matchAll(patroon)].map(([, code]) => code))];

/**
 * Per kind, the codes the model emits and the table their text lives in:
 * - the parameter codes of `parameters_2026` (the trace's parameter names);
 * - F12's reasons: F01's out-of-scope reasons (`buiten("…")`) and F12's own `code: "…"`
 *   literals that are not a missing item;
 * - F12's missing items: its `code: "…"` literals for data and context items, its optional
 *   `["D21"]`-style items, and F04's left-out items (`{ code: "D17", waarde: … }`);
 * - the action strings of `acties`;
 * - scenario B's `extraInhoudingSoort` values (F10).
 */
function codesUitModel(xml) {
  const F12 = beslissing(xml, 'berekeningsstatus');
  const f12Codes = alle(F12, /code: "([^"]+)"/g);
  const isOntbrekend = (code) =>
    /^D\d\d$/.test(code) || ['BELASTINGJAAR', 'PEILDATUM'].includes(code);
  const soortFunctie = beslissing(xml, 'verwacht_saldo').match(/inhoudingSoortVan: function[^\n]*/);
  return {
    parameters: alle(beslissing(xml, 'parameters_2026'), /\{ code: "([^"]+)", waarde:/g),
    redenen: [
      ...alle(beslissing(xml, 'belastingplicht_en_scope'), /buiten\("([^"]+)"\)/g),
      ...f12Codes.filter((code) => !isOntbrekend(code)),
    ],
    ontbrekend: [
      ...f12Codes.filter(isOntbrekend),
      ...alle(F12, /\["(D\d\d)"\]/g),
      ...alle(beslissing(xml, 'belastbaar_inkomen'), /\{ code: "(D\d\d)", waarde:/g),
    ],
    acties: alle(beslissing(xml, 'acties'), /"([a-z]+(?:-[a-z]+)+)"/g),
    extraInhoudingSoorten: soortFunctie ? alle(soortFunctie[0], /"([A-Z]+)"/g) : [],
  };
}

/** The codes of the model without a text, per kind. */
function zonderTekst(xml) {
  const codes = codesUitModel(xml);
  const tabellen = {
    parameters: PARAMETERS,
    redenen: REDENEN,
    ontbrekend: ONTBREKEND,
    acties: ACTIES,
    extraInhoudingSoorten: PROGNOSE.scenarios.B.extraInhouding,
  };
  return Object.fromEntries(
    Object.entries(codes).map(([soort, lijst]) => [
      soort,
      lijst.filter((code) => !Object.hasOwn(tabellen[soort], code)),
    ])
  );
}

describe('every code in the DMN has its text (review M4)', () => {
  test('finds every kind of code in the model', () => {
    const codes = codesUitModel(MODEL);
    expect(codes.parameters).toHaveLength(31);
    expect(codes.redenen).toEqual(
      expect.arrayContaining([
        'BELASTINGJAAR_NIET_2026',
        'NIET_IN_NEDERLAND',
        'INKOMSTENBRON_BUITEN_SCOPE',
        'AOW_NIET_HEEL_JAAR',
        'PARAMETERS_TE_BEVESTIGEN',
        'BURGEROPGAVE',
        'LHK_ONBEKEND',
        'COMPLEETHEID_NIET_BEVESTIGD',
        'UITKOMST_ONVOLLEDIG',
      ])
    );
    expect(codes.redenen).toHaveLength(9);
    expect([...codes.ontbrekend].sort()).toEqual(
      [
        'BELASTINGJAAR',
        'PEILDATUM',
        'D02',
        'D03',
        'D04',
        'D05',
        'D06',
        'D07',
        'D09',
        'D10',
        'D11',
        'D12',
        'D14',
        'D15',
        'D17',
        'D18',
        'D19',
        'D21',
        'D22',
      ].sort()
    );
    expect([...codes.acties].sort()).toEqual(
      [
        'bereken-later-opnieuw',
        'controleer-loonheffingskorting',
        'overweeg-voorlopige-aanslag',
        'vraag-advies-belastingdienst',
        'vraag-ontbrekende-gegevens-op',
      ].sort()
    );
    expect([...codes.extraInhoudingSoorten].sort()).toEqual(['GEEN', 'MEER', 'MINDER']);
  });

  test('every code of the model has its text in teksten.js', () => {
    expect(zonderTekst(MODEL)).toEqual({
      parameters: [],
      redenen: [],
      ontbrekend: [],
      acties: [],
      extraInhoudingSoorten: [],
    });
  });

  test('a code added to the model alone is reported', () => {
    const gewijzigd = MODEL.replace(
      '[{ code: "UITKOMST_ONVOLLEDIG" }]',
      '[{ code: "UITKOMST_ONVOLLEDIG" }, { code: "NIEUWE_REDEN" }, { code: "D99" }]'
    ).replace('["bereken-later-opnieuw"])', '["bereken-later-opnieuw", "nieuwe-actie"])');
    expect(gewijzigd).not.toBe(MODEL);
    const ontbreekt = zonderTekst(gewijzigd);
    expect(ontbreekt.redenen).toEqual(['NIEUWE_REDEN']);
    expect(ontbreekt.ontbrekend).toEqual(['D99']);
    expect(ontbreekt.acties).toEqual(['nieuwe-actie']);
  });
});
