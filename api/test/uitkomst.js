// Test helpers for the trace: a DMN result in the shape of the entry decision (plan Task 17,
// with the outputs added from Task 12: per scenario `ingehouden`, `F03.alleBox1`, the gross totals and per
// source `heelJaar` in F04, `F11.ja`, and `F12.redenen` as `{ code, bronId? }`), with Bram's
// figures from the spec, and stand-in texts for the trace's hook. The forecast's own
// fixtures, one per scenario, are in test/fixtures/uitkomst-*.json. The real texts
// come from api/src/mock/teksten.js (Tasks 11 and 12).

const FO = { code: 'FO', titel: 'Integraal functioneel ontwerp MVP PersoonlijkeAssistent v0.2' };
const BD_CIJFERS = {
  code: 'BD-cijfers',
  titel: 'Belastingdienst, Cijferbijlage loonheffingen 2026, Uitgave 3',
  url: 'https://download.belastingdienst.nl/belastingdienst/docs/bijlage-nieuwsbrief-loonheffingen-2026-lh2091b63fd.pdf',
};

const scenario = (velden) => ({
  jaarheffing: 11528.04,
  kortingen: 1466.12,
  zvwVerschuldigd: 2667.5,
  ingehoudenLh: 892.54,
  ingehoudenZvw: 2667.51,
  ingehouden: 3560.05,
  voorlopigeAanslag: 0,
  saldo: 10635.49,
  soort: 'BIJBETALEN',
  ...velden,
});

/** Bram's result, scenario A at the spec's figures. A fresh copy on every call. */
export const voorbeeldUitkomst = () => ({
  parameters: {
    id: '2026.1',
    bevestigd: false,
    waarden: [
      {
        code: 'eersteSchijfGrens',
        waarde: 38883,
        eenheid: 'EURO',
        bronnen: [FO, { code: 'BD-box1', titel: 'Belastingdienst, Box 1', url: null }],
        status: 'UIT_HET_ONTWERP',
      },
      {
        code: 'tariefSchijf1Belasting',
        waarde: 8.1,
        eenheid: 'PROCENT',
        bronnen: [BD_CIJFERS],
        status: 'TE_BEVESTIGEN',
      },
    ],
  },
  F01: { binnenScope: true, reden: null },
  F02: { aowHeelJaar: true, eersteSchijfGrens: 38883, tariefgroep: 'AOW' },
  F03: {
    bronnen: [
      { bronId: 'b-3k9q', box: 1, arbeidsinkomen: false },
      { bronId: 'b-7m2x', box: 1, arbeidsinkomen: false },
      { bronId: 'b-p4tz', box: 1, arbeidsinkomen: false },
    ],
    alleBox1: true,
  },
  F04: {
    belastbaarInkomenBox1: 55000,
    verzamelinkomen: 55000,
    bijdrageInkomenZvw: 55000,
    totaalBruto: 50000,
    alOntvangen: 34650,
    nogVerwacht: 15350,
    bronnen: [
      { bronId: 'b-3k9q', heelJaar: 12000 },
      { bronId: 'b-7m2x', heelJaar: 20000 },
      { bronId: 'b-p4tz', heelJaar: 18000 },
    ],
  },
  F05: { belastingEnPremies: 12994.16, belastingdeel: 5896.5, premiedeel: 7097.66 },
  F06: { nominaal: 748.82 },
  F07: { nominaal: 717.3 },
  F08: { nominaal: 0 },
  arbeidskorting: { nominaal: 0 },
  toepasbareKortingen: { nominaal: 1466.12, toepasbaar: 1466.12 },
  zvw: { verschuldigd: 2667.5 },
  F09: {
    A: { totaalLh: 892.54, totaalZvw: 2667.51, vervallen: [] },
    B: { totaalLh: 892.54, totaalZvw: 2667.51, vervallen: [] },
  },
  scenarios: {
    A: scenario({}),
    B: scenario({
      saldo: 8555.97,
      instantie: 'b-3k9q',
      extraInhoudingPerMaand: 519.88,
      nietMeegerekend: [],
    }),
    C: scenario({
      voorlopigeAanslag: 10635.49,
      saldo: 0,
      soort: 'NIHIL',
      termijnen: 4,
      termijnbedrag: 2658.87,
      laatsteTermijn: 2658.88,
    }),
  },
  F11: { aantalJa: 3, ja: ['b-3k9q', 'b-7m2x', 'b-p4tz'], onbekend: [], signaal: true },
  F12: {
    status: 'INDICATIEF',
    redenen: [{ code: 'PARAMETERS_TE_BEVESTIGEN' }, { code: 'BURGEROPGAVE' }],
    ontbrekend: [{ code: 'D14', bronId: 'b-7m2x' }],
  },
  acties: [
    'controleer-loonheffingskorting',
    'overweeg-voorlopige-aanslag',
    'bereken-later-opnieuw',
  ],
  standaardInstantie: 'b-3k9q',
});

/** Stand-in texts for the trace: each names what it was asked for, so tests can see it. */
export const testTeksten = {
  gegeven: (gegeven) => `omschrijving ${gegeven}`,
  parameter: (code) => `naam ${code}`,
  regel: (regel) => ({
    omschrijving: `omschrijving ${regel}`,
    grondslag: `grondslag ${regel}`,
    uitkomstTekst: `uitkomst ${regel}`,
  }),
  reden: ({ code, bronId }) => `reden ${code}${bronId ? ` ${bronId}` : ''}`,
};
