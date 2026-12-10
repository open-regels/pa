// The eight steps of the journey, for the step indicator above the H1 of the step pages 1b to 8
// (spec, "Information architecture"; erratum E8: the indicator counts the eight screens, and the
// start page has none). Navigation only: which route is which step, and the one before it.

export const STAPPEN = [
  { nummer: 1, naam: 'Persoonlijke situatie', pad: '/situatie' },
  { nummer: 2, naam: 'Inkomstenbronnen', pad: '/inkomsten' },
  { nummer: 3, naam: 'Inkomsten en inhoudingen controleren', pad: '/loonheffingskorting' },
  { nummer: 4, naam: 'Jaarprognose', pad: '/inkomen' },
  { nummer: 5, naam: 'Belastingprognose', pad: '/prognose' },
  { nummer: 6, naam: 'Uitleg berekening', pad: '/uitleg' },
  { nummer: 7, naam: "Scenario's", pad: '/scenarios' },
  { nummer: 8, naam: 'Vervolgstappen', pad: '/volgende-stap' },
] as const;

export type StapPad = (typeof STAPPEN)[number]['pad'];

/** Where `Vorige stap` leads from step 1: the start page, which is no step itself. */
const START = '/';

/** The step indicator's props for a step page: number, total, name and the previous route. */
export function stapVan(pad: StapPad) {
  const index = STAPPEN.findIndex((stap) => stap.pad === pad);
  const stap = STAPPEN[index];
  // StapPad allows only the steps' own routes, so this cannot happen.
  if (!stap) throw new Error(`No step for ${pad}`);
  const vorige = STAPPEN[index - 1]?.pad ?? START;
  return { nummer: stap.nummer, totaal: STAPPEN.length, naam: stap.naam, vorige };
}
