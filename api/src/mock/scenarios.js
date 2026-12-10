// The four simulated citizens, one block of data per mock source. Figures are the spec's
// "Mock data"; the source ids and display names are the ones in api/openapi.yaml's examples.
//
// - No BSN: the person has no identifier at all (spec: D01 is not in the mock).
// - `inhoudingsplichtigeId` (D09) is a fictional loonheffingennummer. It exists only for the
//   DMN's deduplication and must never reach an API response: resources show `bronId`, `naam`
//   and `uitvoerder`, never this field.
// - A missing value is `null`, never 0.

export const PEILDATUM = '2026-08-31';
export const BELASTINGJAAR = 2026;

// The opaque id of the simulated person (contract example `p-5h8r`); the same person in every
// scenario. It says nothing about the citizen.
export const PERSOON_ID = 'p-5h8r';

export const BRON_SVB = 'b-3k9q';
export const BRON_METABO = 'b-7m2x';
export const BRON_RECYCLE_STEEL = 'b-p4tz';

const brp = {
  geboortedatum: '1958-05-12',
};

const svb = {
  aowIngangsdatum: '2025-05-12',
  aowNormAlleenstaande: false,
};

const belastingdienst = {
  fiscaleWoonplaats: 'NL',
  // D20: the fiscal partner, as the Belastingdienst knows it (spec screen 1b).
  fiscalePartner: true,
  aanslag: { box2: 0, box3: 0, aftrekposten: 0, voorlopigeAanslag: 0 },
};

// One income relation as UWV Polisadministratie delivers it. The period is the whole tax
// year (the spec gives no other dates); the expected amounts are what is still to come.
function polisBron(basis) {
  return {
    ingangsdatum: '2026-01-01',
    einddatum: null,
    lhkStatus: 'JA',
    ingehoudenLh: 0,
    verwachtLh: 0,
    ...basis,
  };
}

const bramPolis = [
  polisBron({
    bronId: BRON_SVB,
    inhoudingsplichtigeId: 'LH-FICT-01',
    type: 'AOW',
    naam: 'AOW — SVB',
    uitvoerder: 'SVB',
    brutoGerealiseerd: 8300,
    brutoVerwacht: 3700,
    bijzondereUitkeringen: 900,
    ingehoudenZvw: 402.55,
    verwachtZvw: 179.45,
  }),
  polisBron({
    bronId: BRON_METABO,
    inhoudingsplichtigeId: 'LH-FICT-02',
    type: 'PENSIOEN',
    naam: 'Pensioen — Metabo BV',
    uitvoerder: 'Metabo BV',
    brutoGerealiseerd: 13850,
    brutoVerwacht: 6150,
    bijzondereUitkeringen: 1550,
    ingehoudenZvw: 671.73,
    verwachtZvw: 298.27,
  }),
  polisBron({
    bronId: BRON_RECYCLE_STEEL,
    inhoudingsplichtigeId: 'LH-FICT-03',
    type: 'PENSIOEN',
    naam: 'Pensioen — Recycle Steel BV',
    uitvoerder: 'Recycle Steel BV',
    brutoGerealiseerd: 12500,
    brutoVerwacht: 5500,
    bijzondereUitkeringen: 1500,
    ingehoudenZvw: 606.25,
    verwachtZvw: 266.75,
  }),
];

function kopie(bronnen) {
  return structuredClone(bronnen);
}

function pasToe(bronnen, bronId, wijziging) {
  return kopie(bronnen).map((b) => (b.bronId === bronId ? { ...b, ...wijziging } : b));
}

// LHK at SVB only. Metabo 23.000 and Recycle Steel 20.000 withhold 17,85 % on their own
// gross. The split follows Bram's derivation: year = 12 x monthly + May holiday allowance
// (1.550 / 1.500), expected = 4 x monthly, realised = 8 x monthly + allowance; amounts to
// cents. Metabo 1.787,50 a month: 15.850 + 7.150. Recycle Steel 1.541,67 a month (rounded):
// 13.833,33 + 6.166,67. LH and Zvw (4,85 %) are on the realised part, half up; the expected
// part is the annual total minus it, so the totals are exactly 4.105,50 / 3.570,00 (LH) and
// 1.115,50 / 970,00 (Zvw).
const lhkEenPolis = [
  kopie(bramPolis)[0],
  polisBron({
    ...kopie(bramPolis)[1],
    lhkStatus: 'NEE',
    brutoGerealiseerd: 15850,
    brutoVerwacht: 7150,
    ingehoudenLh: 2829.23,
    verwachtLh: 1276.27,
    ingehoudenZvw: 768.73,
    verwachtZvw: 346.77,
  }),
  polisBron({
    ...kopie(bramPolis)[2],
    lhkStatus: 'NEE',
    brutoGerealiseerd: 13833.33,
    brutoVerwacht: 6166.67,
    ingehoudenLh: 2469.25,
    verwachtLh: 1100.75,
    ingehoudenZvw: 670.9,
    verwachtZvw: 299.1,
  }),
];

function scenario(polis) {
  return { brp, svb, belastingdienst, polis };
}

export const SCENARIOS = {
  bram: scenario(bramPolis),
  'lhk-een': scenario(lhkEenPolis),
  'lhk-onbekend': scenario(pasToe(bramPolis, BRON_RECYCLE_STEEL, { lhkStatus: 'ONBEKEND' })),
  'lh-ontbreekt': scenario(pasToe(bramPolis, BRON_METABO, { ingehoudenLh: null })),
};

export const SCENARIO_NAMEN = Object.keys(SCENARIOS);
