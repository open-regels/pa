// Generated inputs for the comparison of the two engines (vergelijking.test.js): fictional
// persons with the fields of `toInvoer`, mostly complete, so that the amounts are reached. The
// values are chosen for variety, not to be likely.

/** A random number generator with a seed (mulberry32): values from 0 up to, not including, 1. */
export function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PEILDATUM = '2026-08-31';
const ZVW_INHOUDING = 0.0485;

const centen = (bedrag) => Math.round(bedrag * 100) / 100;

/** The choices one case is made of, on one generator. */
function keuzes(random) {
  const kans = (p) => random() < p;
  const geheel = (van, tot) => van + Math.floor(random() * (tot - van + 1));
  const uit = (lijst) => lijst[geheel(0, lijst.length - 1)];
  const bedrag = (max) => (kans(0.5) ? Math.round(random() * max) : centen(random() * max));
  const datum = (jaar) =>
    `${jaar}-${String(geheel(1, 12)).padStart(2, '0')}-${String(geheel(1, 28)).padStart(2, '0')}`;
  return { kans, geheel, uit, bedrag, datum };
}

function bron({ kans, uit, bedrag }, index) {
  const type = index === 0 ? 'AOW' : uit(['PENSIOEN', 'PENSIOEN', 'LOON', 'LIJFRENTE']);
  const maximum = type === 'AOW' ? 14000 : uit([8000, 40000, 120000]);
  const brutoGerealiseerd = kans(1 / 12) ? 0 : bedrag(maximum);
  const brutoVerwacht = bedrag(brutoGerealiseerd * 0.6);
  const inhouding = uit([0, 0.08, 0.2, 0.37, 0.5]);
  return {
    bronId: `b-000${index + 1}`,
    inhoudingsplichtigeId: `P${index + 1}`,
    type,
    herkomst: type === 'LIJFRENTE' && kans(0.5) ? 'BURGER' : 'BRON',
    peildatum: PEILDATUM,
    ingangsdatum: '2026-01-01',
    einddatum: null,
    lhkStatus: uit(['JA', 'NEE', 'NEE', 'ONBEKEND']),
    brutoGerealiseerd,
    brutoVerwacht,
    bijzondereUitkeringen: bedrag(brutoGerealiseerd * 0.1),
    ingehoudenLh: centen(brutoGerealiseerd * inhouding),
    ingehoudenZvw: centen(brutoGerealiseerd * ZVW_INHOUDING),
    verwachtLh: centen(brutoVerwacht * inhouding),
    verwachtZvw: centen(brutoVerwacht * ZVW_INHOUDING),
  };
}

/** One case: the decision inputs `{ persoon, bronnen, aanslag, context }`. */
export function willekeurigeInvoer(random) {
  const k = keuzes(random);
  const { kans, geheel, uit, bedrag, datum } = k;
  const geboortejaar = geheel(1940, 1959);
  const geboortedatum = datum(geboortejaar);
  const persoon = {
    geboortedatum,
    aowIngangsdatum: kans(0.1) ? datum(2026) : `${geboortejaar + 66}${geboortedatum.slice(4)}`,
    fiscaleWoonplaats: 'NL',
    fiscalePartner: kans(0.5),
    aowNormAlleenstaande: kans(0.5),
  };

  const bronnen = Array.from({ length: geheel(1, 5) }, (_, index) => bron(k, index));
  // One source delivered twice, with other amounts, so it shows which record F09 keeps.
  if (kans(0.1)) {
    const eerste = uit(bronnen);
    bronnen.push({
      ...eerste,
      bronId: 'b-0009',
      brutoGerealiseerd: centen(eerste.brutoGerealiseerd * 0.9),
    });
  }

  const aanslag = {
    box2: kans(0.8) ? 0 : bedrag(20000),
    box3: kans(0.6) ? 0 : bedrag(5000),
    aftrekposten: kans(0.6) ? 0 : bedrag(10000),
    voorlopigeAanslag: kans(0.1) ? null : kans(0.5) ? 0 : bedrag(8000),
  };
  const context = {
    belastingjaar: 2026,
    peildatum: PEILDATUM,
    compleetBevestigd: kans(0.5),
    scenarioBInstantie: kans(0.25) ? uit(bronnen).bronId : null,
  };

  if (kans(0.1)) {
    const ontbreekt = uit(['ingehoudenLh', 'geboortedatum', 'fiscaleWoonplaats']);
    (ontbreekt === 'ingehoudenLh' ? uit(bronnen) : persoon)[ontbreekt] = null;
  }
  return { persoon, bronnen, aanslag, context };
}
