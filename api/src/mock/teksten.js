// The texts the API returns, in Dutch at B1, keyed by code. Each is a function of the values
// it shows, so a resource maps a decision outcome or a source value to its text and adds
// nothing else. The wording is the spec's (docs/superpowers/specs/2026-12-09-pa-baseline-
// design.md, screens 1b to 3b and "Shared states"); where the spec has none, the contract's
// examples (api/openapi.yaml) are used verbatim. All copy is mock copy, pending the owner's B1
// review (open question 1).
//
// Only presentation lives here: formatting an amount, joining names. No rule, threshold or
// choice: those come from the decision (F01-F12) and the sources.

// Whole euros without decimals (`€ 38.883`), otherwise with cents (`€ 10.635,49`). Intl puts a
// no-break space after the euro sign; the copy uses a plain space.
const heleEuros = new Intl.NumberFormat('nl-NL', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const metCenten = new Intl.NumberFormat('nl-NL', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
// Only a number is formatted: a missing amount (null, undefined) is never shown as € 0. The
// TypeError tells the resource that the decision's output was not usable.
const getal = (bedrag) => {
  if (typeof bedrag !== 'number' || !Number.isFinite(bedrag)) {
    throw new TypeError('An amount to show is not a number');
  }
  return bedrag;
};
export const euro = (bedrag) =>
  (Number.isInteger(getal(bedrag)) ? heleEuros : metCenten).format(bedrag).replace(/\s/g, ' ');

/** Always with cents: `€ 717,30`, `€ 0,00`, `€ 55.000,00` (contract, getPrognose examples). */
export const euroMetCenten = (bedrag) => metCenten.format(getal(bedrag)).replace(/\s/g, ' ');

// A percentage as the parameter set writes it (17.85 → `17,85%`, contract examples).
const procenten = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 3 });
export const procent = (waarde) => `${procenten.format(getal(waarde))}%`;

// `SVB, Metabo BV en Recycle Steel BV`.
const opsomming = new Intl.ListFormat('nl', { type: 'conjunction' });
export const namen = (lijst) => opsomming.format(lijst);

/** Shown in place of a rule's text when the rule engine cannot be reached (spec, Shared states). */
export const NIET_BESCHIKBAAR = 'Deze uitleg is nu niet beschikbaar.';

// The kind of an income source as it appears in a name. Contract examples: `AOW — SVB`,
// `Pensioen — Metabo BV`, `Lijfrente — Verzekeraar Zekerheid`.
const SOORT = { AOW: 'AOW', PENSIOEN: 'Pensioen', LIJFRENTE: 'Lijfrente' };

const soortVan = (type) => {
  if (!Object.hasOwn(SOORT, type)) throw new Error(`No text for income type ${type}`);
  return SOORT[type];
};

/** The name of an income source on screen 2: `Lijfrente — Verzekeraar Zekerheid`. */
export const bronNaam = (type, uitvoerder) => `${soortVan(type)} — ${uitvoerder}`;

/** The name of a row on screen 3: `SVB — AOW` (contract, listLoonheffingskorting). */
export const lhkNaam = (type, uitvoerder) => `${uitvoerder} — ${soortVan(type)}`;

export const REGELS = {
  F01: {
    /** Screen 1b, F01 within scope. */
    binnen: () =>
      'U valt binnen deze berekening. U woont in Nederland en u hebt inkomsten uit AOW, pensioen of lijfrente.',
    /**
     * Screen 1b, F01 out of scope, by the decision's reason code. The spec gives one example
     * text; the reason codes are the decision's (plan Task 16). PROVISIONAL code name.
     */
    buiten: {
      NIET_IN_NEDERLAND: () =>
        'U woont volgens de Belastingdienst niet in Nederland. Dan kunnen we uw belasting hier niet berekenen.',
      // NOT IN THE SPEC OR THE CONTRACT: proposed wording, pending the owner's B1 review. The
      // decision's reason for a tax year other than 2026 (T12, plan Task 16).
      BELASTINGJAAR_NIET_2026: () =>
        'Deze berekening is alleen voor het jaar 2026. Voor een ander jaar kunnen we uw belasting hier niet berekenen.',
      // NOT IN THE SPEC OR THE CONTRACT: proposed wording, pending the owner's B1 review. The
      // decision's reason for an income type other than AOW, pensioen, lijfrente or loon.
      INKOMSTENBRON_BUITEN_SCOPE: () =>
        'U hebt inkomsten die deze berekening niet kent. Dan kunnen we uw belasting hier niet berekenen.',
    },
  },
  F02: {
    /** Screen 1b, F02 for someone with the AOW age all of 2026. */
    aow: (eersteSchijfGrens) =>
      `U hebt het hele jaar 2026 de AOW-leeftijd. Daarom betaalt u een lager tarief in de eerste belastingschijf. Die schijf loopt voor u tot ${euro(eersteSchijfGrens)}.`,
  },
  F11: {
    /** Screen 3, the signal of F11, with the decision's count. */
    signaal: (aantalJa) =>
      `Aandachtspunt: de loonheffingskorting staat bij ${aantalJa} instanties aan. Dat mag maar bij één instantie. Daardoor wordt er waarschijnlijk te weinig belasting ingehouden.`,
    /** Screen 3, added to the signal for the payers whose status is not known. */
    aanvulling: (uitvoerders) =>
      `Bij ${namen(uitvoerders)} weten we het niet. Misschien staat de korting daar ook aan.`,
  },
};

/** Screen 3, a row whose loonheffingskorting status is `ONBEKEND`. */
export const LHK_ONBEKEND =
  'We weten niet of de korting hier aanstaat. We tellen dit niet als nee.';

/** Screen 2, a source card naming an amount the source did not deliver, by data item code. */
export const ONTBREEKT_OP_KAART = {
  D14: () => 'Ingehouden loonheffing ontbreekt.',
};

/**
 * Status reasons and missing items of F12, as the forecast shows them (contract, getPrognose
 * examples; spec, lhk-onbekend), by the decision's code. A reason about one payer gets that
 * payer's name. Used by getPrognose and its trace.
 */
export const REDENEN = {
  PARAMETERS_TE_BEVESTIGEN: () =>
    'De bedragen en percentages voor 2026 moet de Belastingdienst nog bevestigen.',
  BURGEROPGAVE: () =>
    'U hebt de lijfrente zelf opgegeven. Die gegevens komen niet van de uitvoerder.',
  LHK_ONBEKEND: (uitvoerder) =>
    `Bij ${uitvoerder} weten we niet of de loonheffingskorting aanstaat.`,
  // NOT IN THE SPEC OR THE CONTRACT: proposed wording, pending the owner's B1 review. The
  // code is the one plan Task 17's status test names; spec F12 rule 2 (list not confirmed).
  COMPLEETHEID_NIET_BEVESTIGD: () => 'U hebt nog niet bevestigd dat dit al uw inkomsten zijn.',
  // F12 under NIET_BEREKENBAAR when F01 puts the citizen out of scope: F01's own reason code,
  // with screen 1b's text for it.
  NIET_IN_NEDERLAND: () => REGELS.F01.buiten.NIET_IN_NEDERLAND(),
  BELASTINGJAAR_NIET_2026: () => REGELS.F01.buiten.BELASTINGJAAR_NIET_2026(),
  INKOMSTENBRON_BUITEN_SCOPE: () => REGELS.F01.buiten.INKOMSTENBRON_BUITEN_SCOPE(),
  // NOT IN THE SPEC OR THE CONTRACT: proposed wording, pending the owner's B1 review. F12: not
  // the AOW age all of 2026; parameter set 2026.2 has rates for that situation only.
  AOW_NIET_HEEL_JAAR: () =>
    'U hebt niet het hele jaar 2026 de AOW-leeftijd. Voor die situatie kunnen we uw belasting hier nog niet berekenen.',
  // NOT IN THE SPEC OR THE CONTRACT: proposed wording, pending the owner's B1 review. F12: a
  // total could not be computed, though no item is missing (plan, note for Task 17).
  UITKOMST_ONVOLLEDIG: () => 'Met de gegevens die er nu zijn, kunnen we niet alles uitrekenen.',
};
/**
 * Missing items of F12, by the decision's code. A text with a parameter names the payer: the
 * decision gives those codes with a `bronId`, the others without (the person, the context).
 */
export const ONTBREKEND = {
  D14: (uitvoerder) => `${uitvoerder} heeft niet doorgegeven hoeveel loonheffing is ingehouden.`,
  // NOT IN THE SPEC OR THE CONTRACT: proposed wording below, pending the owner's B1 review.
  // About one payer (with a bronId):
  D06: (uitvoerder) => `${uitvoerder} heeft niet doorgegeven wat voor inkomsten het zijn.`,
  D07: (uitvoerder) => `${uitvoerder} heeft niet doorgegeven wanneer de uitkering begon.`,
  D09: (uitvoerder) => `${uitvoerder} heeft niet doorgegeven wie de loonheffing inhoudt.`,
  D10: (uitvoerder) =>
    `${uitvoerder} heeft niet doorgegeven of de loonheffingskorting wordt toegepast.`,
  D11: (uitvoerder) => `${uitvoerder} heeft niet doorgegeven hoeveel u al hebt ontvangen.`,
  D12: (uitvoerder) => `${uitvoerder} heeft niet doorgegeven hoeveel u dit jaar nog krijgt.`,
  D15: (uitvoerder) => `${uitvoerder} heeft niet doorgegeven hoeveel bijdrage Zvw is ingehouden.`,
  // About the person or the calculation (no bronId):
  BELASTINGJAAR: () => 'We weten niet over welk jaar we moeten rekenen.',
  PEILDATUM: () => 'We weten niet tot welke datum de gegevens gaan.',
  D02: () => 'Uw geboortedatum ontbreekt.',
  D03: () => 'We weten niet in welk land u woont voor de belasting.',
  D04: () => 'We weten niet sinds wanneer u AOW krijgt.',
  D05: () => 'We hebben geen inkomsten van u gevonden.',
  D17: () => 'Uw inkomen uit box 2 ontbreekt. We hebben het niet meegeteld.',
  D18: () => 'Uw inkomen uit sparen en beleggen (box 3) ontbreekt. We hebben het niet meegeteld.',
  D19: () => 'Uw aftrekposten ontbreken. We hebben ze niet meegeteld.',
  D21: () =>
    'We weten niet of u AOW krijgt als alleenstaande. De alleenstaandeouderenkorting hebben we niet meegeteld.',
  D22: () => 'We weten niet of u al een voorlopige aanslag betaalt. Die hebben we niet meegeteld.',
};

/** Screens 4 to 7: the forecast's own texts (spec, screens 4 to 7; contract, getPrognose). */
export const PROGNOSE = {
  /** Screen 5, the rows of `Opbouw van het verwachte saldo`, by row code. */
  opbouw: {
    BELASTING_EN_PREMIES: 'Verwachte belasting en premies',
    HEFFINGSKORTINGEN: 'Heffingskortingen',
    BIJDRAGE_ZVW: 'Verwachte bijdrage Zvw',
    INGEHOUDEN: 'Ingehouden loonheffing en Zvw',
    VOORLOPIGE_AANSLAG: 'Voorlopige aanslag betaald',
    SALDO: 'Verwacht saldo',
  },
  /** Screen 5, the signal of F11 in the forecast, with the decision's count. */
  signaal: (aantalJa) =>
    `De loonheffingskorting staat bij ${aantalJa} instanties aan. Daardoor is er dit jaar te weinig ingehouden.`,
  /** Screen 6, the four steps with the decision's amounts. */
  uitleg: {
    SAMENVOEGEN: (totaalBruto) =>
      `De berekening kijkt naar al uw inkomsten samen: ${euro(totaalBruto)} in 2026. Elke instantie ziet alleen haar eigen uitkering.`,
    TARIEVEN: (eersteSchijfGrens, tarief1, tarief2) =>
      `Over de eerste ${euro(eersteSchijfGrens)} betaalt u ${procent(tarief1)}. Over wat u daarboven verdient betaalt u ${procent(tarief2)}. Elke instantie rekent alleen met het lage tarief, omdat zij uw andere inkomsten niet ziet.`,
    HEFFINGSKORTINGEN: (ahk, ok) =>
      `Hoe hoger uw inkomen, hoe minder korting u krijgt. Uw algemene heffingskorting is ${euroMetCenten(ahk)} en uw ouderenkorting ${euroMetCenten(ok)}. De instanties gaan uit van de volle korting.`,
    VOORHEFFINGEN: (ingehouden) =>
      `Wat de instanties al hebben ingehouden, trekken we af van wat u moet betalen. Dat is ${euroMetCenten(ingehouden)}.`,
  },
  /** Screen 6 under NIET_BEREKENBAAR: the same steps in general words, without amounts. */
  uitlegZonderBedragen: {
    SAMENVOEGEN: () =>
      'De berekening kijkt naar al uw inkomsten samen. Elke instantie ziet alleen haar eigen uitkering.',
    TARIEVEN: (tarief1, tarief2) =>
      `Over het eerste deel van uw inkomen betaalt u ${procent(tarief1)}. Over wat u daarboven verdient betaalt u ${procent(tarief2)}. Elke instantie rekent alleen met het lage tarief, omdat zij uw andere inkomsten niet ziet.`,
    HEFFINGSKORTINGEN: () =>
      'Hoe hoger uw inkomen, hoe minder korting u krijgt. De instanties gaan uit van de volle korting.',
    VOORHEFFINGEN: () =>
      'Wat de instanties al hebben ingehouden, trekken we af van wat u moet betalen.',
  },
  /** Screen 7, the scenario cards. A's text is given only with the F11 signal. */
  scenarios: {
    A: { titel: 'Huidige situatie', tekst: 'Loonheffingskorting bij meerdere instanties actief.' },
    B: {
      titel: 'Korting bij één instantie',
      /**
       * B's change in monthly withholding, by the decision's `extraInhoudingSoort`, with its
       * `extraInhoudingBedrag` (never negative; owner, Part 4 final review I1). `september` is
       * the month after the mock's peildatum, 31 August (spec, screen 7).
       */
      extraInhouding: {
        MEER: (bedrag) => `Vanaf september wordt er per maand ${euro(bedrag)} meer ingehouden.`,
        // NOT IN THE SPEC OR THE CONTRACT: proposed wording, pending the owner's B1 review.
        MINDER: (bedrag) => `Vanaf september wordt er per maand ${euro(bedrag)} minder ingehouden.`,
        // NOT IN THE SPEC OR THE CONTRACT: proposed wording, pending the owner's B1 review.
        GEEN: () => 'Er wordt per maand niet meer en niet minder ingehouden.',
      },
    },
    C: { titel: 'Voorlopige aanslag' },
  },
  /** Screen 7, scenario B: a payer whose effect the decision did not count (contract). */
  nietMeegerekend: {
    LHK_ONBEKEND: (uitvoerder) =>
      `Bij ${uitvoerder} weten we niet of de korting nu aanstaat. Het effect daar is niet meegerekend.`,
  },
};

/**
 * Screen 6b, the trace: what each input is, by data item code or input name. The wording is
 * the contract's trace example where it has the item.
 */
export const GEGEVENS = {
  D02: 'Geboortedatum',
  D03: 'Fiscale woonstatus',
  D04: 'AOW-status',
  D06: 'Type inkomstenbron',
  D09: 'Inhoudingsplichtige',
  D10: 'Status loonheffingskorting',
  D11: 'Bruto inkomen gerealiseerd',
  D12: 'Bruto inkomen verwacht',
  D13: 'Bijzondere uitkeringen',
  D14: 'Ingehouden loonheffing',
  D15: 'Ingehouden bijdrage Zvw',
  D17: 'Inkomen Box 2',
  D18: 'Inkomen Box 3',
  D19: 'Aftrekposten',
  D20: 'Fiscale partnerstatus',
  D21: 'Alleenstaande ouderenkorting',
  D22: 'Voorlopige aanslag',
  verwachtLh: 'Verwachte loonheffing rest van het jaar',
  verwachtZvw: 'Verwachte bijdrage Zvw rest van het jaar',
  // NOT IN THE SPEC OR THE CONTRACT: proposed wording, pending the owner's B1 review. The
  // contract's trace example leaves these inputs out (Task 18 renews it).
  D07: 'Ingangsdatum inkomstenbron',
  D08: 'Einddatum inkomstenbron',
  belastingjaar: 'Belastingjaar',
  peildatum: 'Peildatum',
  compleetBevestigd: 'Lijst met inkomsten bevestigd als compleet',
  scenarioBInstantie: 'Instantie met loonheffingskorting in scenario B',
};

// NOT IN THE SPEC OR THE CONTRACT: proposed, pending the owner's B1 review. The words of a
// loonheffingskorting status (D10) in the trace. `Onbekend` is a value a source or the citizen
// gave, unlike an input that is missing, which the page shows as `Niet bekend`.
const LHK_STATUS = { JA: 'Ja', NEE: 'Nee', ONBEKEND: 'Onbekend' };

// NOT IN THE SPEC OR THE CONTRACT: proposed, pending the owner's B1 review (Task 30 review M1).
// No scenario B instance was chosen: the decision takes its own default, so the value is not
// unknown.
export const NIET_GEKOZEN = 'Niet gekozen';

// NOT IN THE SPEC OR THE CONTRACT: proposed, pending the owner's B1 review (owner, 11 December
// 2026, Task 30a). An empty end date (D08) is an open-ended relation: the decision counts it to
// the end of the tax year and F12 never names it missing, so it is not unknown.
export const GEEN_EINDDATUM = 'Geen einddatum';

const tekstVan = (tabel, code) => (Object.hasOwn(tabel, code) ? tabel[code] : undefined);

/**
 * Screen 6b, the trace: a coded input value in words (contract `Spoor.invoer[].waardeTekst`),
 * by data item code or input name. Each gets the exact value and `bronVan(bronId)`, the gathered
 * income source of an id (with its display names), and the item's own `bronId`. A value without
 * words gives undefined, and so does a missing value (null), which stays missing; the only nulls
 * with words are an end date that does not apply and a scenario B instance not chosen.
 */
export const INVOERWAARDEN = {
  /** D06, the kind of income, as in a source's name: `Pensioen`. */
  D06: (type) => tekstVan(SOORT, type),
  /** D08, the end date of a source: none means an open-ended relation. A date is no code. */
  D08: (einddatum) => (einddatum === null ? GEEN_EINDDATUM : undefined),
  /** D09, a payer's alias for this calculation: the name of the source's payer. */
  D09: (alias, { bronId, bronVan }) =>
    alias === null ? undefined : (bronVan(bronId)?.uitvoerder ?? undefined),
  /** D10, the loonheffingskorting status. */
  D10: (status) => tekstVan(LHK_STATUS, status),
  /** The citizen's choice for scenario B: the chosen source's name, or none chosen. */
  scenarioBInstantie: (instantie, { bronVan }) =>
    instantie === null ? NIET_GEKOZEN : (bronVan(instantie)?.naam ?? undefined),
};

/** Screen 6b, the names of the parameter values (contract, getPrognose trace example). */
export const PARAMETERS = {
  eersteSchijfGrens: 'Grens eerste schijf, geboren in of na 1946',
  tariefSchijf1Aow: 'Tarief eerste schijf, AOW-leeftijd',
  tariefSchijf1Belasting: 'Waarvan belasting',
  premieAnw: 'Waarvan premie Anw',
  premieWlz: 'Waarvan premie Wlz',
  tariefSchijf2: 'Tarief tweede schijf',
  maximumPremieInkomen: 'Maximum premie-inkomen volksverzekeringen',
  ahkMaximum: 'Algemene heffingskorting, maximum',
  ahkAfbouwgrens: 'Algemene heffingskorting, afbouw vanaf',
  ahkAfbouw: 'Algemene heffingskorting, afbouwpercentage',
  okMaximum: 'Ouderenkorting, maximum',
  okAfbouwgrens: 'Ouderenkorting, afbouw vanaf',
  okAfbouw: 'Ouderenkorting, afbouwpercentage',
  zvwTarief: 'Bijdrage Zvw, percentage',
  zvwMaximum: 'Bijdrage Zvw, maximum bijdrage-inkomen',
  // NOT IN THE SPEC OR THE CONTRACT: proposed names, pending the owner's B1 review, for the
  // other values of parameter set 2026.2 (spec table; the bands of the arbeidskorting from the
  // functional design §3.5).
  eersteSchijfGrensVoor1946: 'Grens eerste schijf, geboren vóór 1946',
  tweedeSchijfGrens: 'Grens tweede schijf',
  premieAow: 'Waarvan premie AOW',
  tariefSchijf3: 'Tarief derde schijf',
  aokBedrag: 'Alleenstaandeouderenkorting',
  akGrens1: 'Arbeidskorting, grens eerste deel',
  akPercentage1: 'Arbeidskorting, percentage eerste deel',
  akGrens2: 'Arbeidskorting, grens tweede deel',
  akBasis2: 'Arbeidskorting, basisbedrag tweede deel',
  akPercentage2: 'Arbeidskorting, percentage tweede deel',
  akGrens3: 'Arbeidskorting, grens derde deel',
  akBasis3: 'Arbeidskorting, basisbedrag derde deel',
  akPercentage3: 'Arbeidskorting, percentage derde deel',
  akBasis4: 'Arbeidskorting, basisbedrag vierde deel',
  akPercentage4: 'Arbeidskorting, afbouwpercentage vierde deel',
  akGrens4: 'Arbeidskorting, nihil vanaf',
};

// The words for a saldo's kind (F10). BIJBETALEN is the contract's.
const SOORT_SALDO = {
  BIJBETALEN: 'Bijbetalen',
  // NOT IN THE SPEC OR THE CONTRACT: proposed, pending the owner's B1 review.
  TERUGKRIJGEN: 'Terugkrijgen',
  // NOT IN THE SPEC OR THE CONTRACT: proposed, pending the owner's B1 review.
  NIHIL: 'Niets bijbetalen of terugkrijgen',
};
// The F12 status as the trace's outcome text. INDICATIEF and NIET_BEREKENBAAR are the
// contract's.
const STATUS_TEKST = {
  // NOT IN THE SPEC OR THE CONTRACT: proposed, pending the owner's B1 review.
  BEREKEND: 'Berekend',
  INDICATIEF: 'Indicatief',
  NIET_BEREKENBAAR: 'Niet berekenbaar',
};
// NOT IN THE SPEC OR THE CONTRACT: proposed wording for a rule row without an amount to show
// (the decision gave no outcome, or the status is NIET_BEREKENBAAR).
export const NIET_BEREKEND = 'Niet berekend.';

const opKeuze = (tabel, sleutel) => {
  if (!Object.hasOwn(tabel, sleutel)) throw new TypeError(`No text for ${sleutel}`);
  return tabel[sleutel];
};

/**
 * Screen 6b, one row per rule: what it does and its legal basis (contract, getPrognose trace
 * example), and its outcome as text. `uitkomst(u, berekenbaar)` gets the decision's exact,
 * non-null outcome; under NIET_BEREKENBAAR (`berekenbaar` false) it names no amount. The texts
 * marked "proposed" are NOT IN THE SPEC OR THE CONTRACT and await the owner's B1 review.
 */
export const REGELTEKSTEN = {
  F01: {
    omschrijving: 'Bepalen toepasselijke belastingplicht',
    grondslag: 'Wet IB 2001, art. 2.1 e.v.',
    // Outside the scope: proposed.
    uitkomst: (u) =>
      u.binnenScope ? 'U valt binnen de berekening.' : 'U valt buiten de berekening.',
  },
  F02: {
    omschrijving: 'Bepalen leeftijdssituatie & tariefgroep',
    grondslag: 'Wet IB 2001, art. 2.10/2.10a; AOW',
    // Not the AOW age all year: proposed.
    uitkomst: (u, berekenbaar) => {
      if (!u.aowHeelJaar) return 'Niet het hele jaar AOW-leeftijd.';
      if (!berekenbaar) return 'Het hele jaar AOW-leeftijd.';
      return `Het hele jaar AOW-leeftijd. De eerste schijf loopt tot ${euro(u.eersteSchijfGrens)}.`;
    },
  },
  F03: {
    omschrijving: 'Classificeren en rubriceeren inkomstenstromen',
    grondslag: 'Wet IB 2001, art. 3.1 & 3.100 e.v.',
    // From the decision's flag `alleBox1` (plan, Task 17 note): the API does not summarise the
    // per-source boxes itself. Not all in box 1: proposed.
    uitkomst: (u) => {
      if (typeof u.alleBox1 !== 'boolean') throw new TypeError('F03 gave no alleBox1');
      return u.alleBox1
        ? 'Alle inkomsten vallen in box 1.'
        : 'Niet alle inkomsten vallen in box 1.';
    },
  },
  F04: {
    omschrijving: 'Bepalen belastbaar inkomen vs. verzamelinkomen',
    grondslag: 'Wet IB 2001, art. 2.17 & 3.1',
    uitkomst: (u, berekenbaar) =>
      berekenbaar ? `Verzamelinkomen ${euroMetCenten(u.verzamelinkomen)}` : NIET_BEREKEND,
  },
  F05: {
    omschrijving: 'Berekenen verschuldigde belasting box 1',
    grondslag: 'Wet IB 2001, art. 2.10 / 2.10a',
    uitkomst: (u, berekenbaar) =>
      berekenbaar ? `Belasting en premies ${euroMetCenten(u.belastingEnPremies)}` : NIET_BEREKEND,
  },
  F06: {
    omschrijving: 'Berekenen algemene heffingskorting (AHK)',
    grondslag: 'Wet IB 2001, art. 8.10',
    uitkomst: (u, berekenbaar) =>
      berekenbaar ? `Algemene heffingskorting ${euroMetCenten(u.nominaal)}` : NIET_BEREKEND,
  },
  F07: {
    omschrijving: 'Berekenen ouderenkorting (OK)',
    grondslag: 'Wet IB 2001, art. 8.17',
    uitkomst: (u, berekenbaar) =>
      berekenbaar ? `Ouderenkorting ${euroMetCenten(u.nominaal)}` : NIET_BEREKEND,
  },
  F08: {
    omschrijving: 'Beoordelen alleenstaandeouderenkorting (AOK)',
    grondslag: 'Wet IB 2001, art. 8.18',
    uitkomst: (u, berekenbaar) =>
      berekenbaar ? `Alleenstaandeouderenkorting ${euroMetCenten(u.nominaal)}` : NIET_BEREKEND,
  },
  F09: {
    omschrijving: 'Aggregeren voorheffingen LB en Zvw',
    grondslag: 'Wet IB 2001, Wet LB 1964 & Zvw',
    // Scenario A, the current situation.
    uitkomst: (u, berekenbaar) =>
      berekenbaar
        ? `Loonheffing ${euroMetCenten(u.A.totaalLh)} en bijdrage Zvw ${euroMetCenten(u.A.totaalZvw)}`
        : NIET_BEREKEND,
  },
  F10: {
    omschrijving: 'Berekenen verwachte eindbalans/ saldo',
    grondslag: 'Wet IB 2001 & Zvw systematiek',
    // Scenario A, the current situation: the kind and the amount (`saldoBedrag`, never
    // negative; `saldo` is signed, owner's decision of 10 December 2026).
    uitkomst: (u, berekenbaar) =>
      berekenbaar
        ? `${opKeuze(SOORT_SALDO, u.A.soort)} ${euroMetCenten(u.A.saldoBedrag)}`
        : NIET_BEREKEND,
  },
  F11: {
    omschrijving: 'Detecteren meervoudige loonheffingskorting',
    grondslag: 'Wet LB 1964, art. 22/23',
    // One payer: proposed.
    uitkomst: (u) =>
      u.aantalJa === 1
        ? 'De loonheffingskorting staat bij 1 instantie aan.'
        : `De loonheffingskorting staat bij ${u.aantalJa} instanties aan.`,
  },
  F12: {
    omschrijving: 'Validatie datakwaliteit & betrouwbaarheid',
    grondslag: 'Functionele kwaliteitsregel',
    uitkomst: (u) => opKeuze(STATUS_TEKST, u.status),
  },
};

/**
 * The actions a page may offer, by type (contract `Actie`). `inkomsten-toevoegen` is screen
 * 2's; `vraag-advies-belastingdienst` is screen 1b's, when the DMN puts the citizen out of
 * scope (F01); the others are the forecast's (plan Task 12), with the contract's texts and
 * links.
 */
export const ACTIES = {
  // Title from the spec (screen 1b). No link: none has been verified.
  'vraag-advies-belastingdienst': () => ({
    type: 'vraag-advies-belastingdienst',
    titel: 'Vraag de Belastingdienst om advies',
    // NOT IN THE SPEC OR THE CONTRACT: proposed, pending the owner's B1 review.
    tekst:
      'Uw situatie past niet in deze berekening. De Belastingdienst kan u vertellen wat voor u geldt.',
  }),
  'inkomsten-toevoegen': () => ({
    type: 'inkomsten-toevoegen',
    titel: 'Krijgt u nog een andere uitkering, bijvoorbeeld een lijfrente?',
    tekst:
      'Een lijfrente van een bank of verzekeraar staat niet in de gegevens die wij kunnen ophalen. Vul hem zelf aan. Dan klopt de berekening beter.',
    linkTekst: 'Inkomsten toevoegen',
    href: '/inkomsten/toevoegen',
  }),
  'controleer-loonheffingskorting': (uitvoerders) => ({
    type: 'controleer-loonheffingskorting',
    titel: 'Controleer uw loonheffingskorting',
    tekst: `Uw loonheffingskorting staat bij ${namen(uitvoerders)} aan. Laat hem alleen bij één instantie aanstaan. Neem contact op met de andere instanties en vraag of zij de korting uitzetten.`,
    linkTekst: 'Meer over de loonheffingskorting',
    href: 'https://www.belastingdienst.nl/wps/wcm/connect/nl/werk-en-inkomen/content/loonheffingskorting-meerdere-inkomens',
  }),
  'overweeg-voorlopige-aanslag': () => ({
    type: 'overweeg-voorlopige-aanslag',
    titel: 'Overweeg een voorlopige aanslag',
    tekst:
      'Bekijk bij de Belastingdienst of aanvragen of aanpassen passend is. Dan betaalt u in termijnen in plaats van in één keer.',
    linkTekst: 'Naar de Belastingdienst',
    href: 'https://www.belastingdienst.nl/wps/wcm/connect/nl/voorlopige-aanslag/voorlopige-aanslag',
  }),
  // `uitvoerders`: the payers of the missing items that have one; `alleenLoonheffing`: those
  // items are all withheld loonheffing (D14); `overPersoon`: an item is about the person or
  // the calculation. With only D14 at payers the text is the spec's (screen 5).
  'vraag-ontbrekende-gegevens-op': ({ uitvoerders, alleenLoonheffing, overPersoon }) => {
    const zinnen = [];
    if (uitvoerders.length > 0) {
      zinnen.push(
        `Vraag ${namen(uitvoerders)} om een uitkeringsspecificatie.`,
        alleenLoonheffing
          ? 'Daar staat op hoeveel loonheffing is ingehouden.'
          : // NOT IN THE SPEC OR THE CONTRACT: proposed, pending the owner's B1 review.
            'Daarop staan de gegevens die nu ontbreken.'
      );
    }
    if (overPersoon) {
      // NOT IN THE SPEC OR THE CONTRACT: proposed, pending the owner's B1 review.
      zinnen.push(
        uitvoerders.length > 0
          ? 'Er ontbreken ook gegevens over u. Vraag de organisatie die ze bijhoudt om ze door te geven.'
          : 'Er ontbreken gegevens over u. Vraag de organisatie die ze bijhoudt om ze door te geven.'
      );
    }
    zinnen.push('Bereken daarna opnieuw.');
    return {
      type: 'vraag-ontbrekende-gegevens-op',
      titel: 'Vraag de ontbrekende gegevens op',
      tekst: zinnen.join(' '),
    };
  },
  'bereken-later-opnieuw': () => ({
    type: 'bereken-later-opnieuw',
    titel: 'Bereken later opnieuw',
    tekst:
      'Nieuwe brongegevens kunnen uw prognose veranderen. Kom terug als u een nieuwe uitkeringsspecificatie krijgt.',
    // Spec 8's button back to the start, as the action's own link (contract 1.4.0, Task 32).
    linkTekst: 'Terug naar het begin',
    href: '/',
  }),
};

/** Problems (contract `Probleem`): title and what the citizen can do. */
export const PROBLEMEN = {
  // Contract, components/responses/BadRequest.
  onleesbaar: { title: 'Aanvraag niet leesbaar', burgerActie: 'Ga terug en probeer het opnieuw.' },
  // Contract, setLoonheffingskorting 404.
  nietGevonden: { title: 'Niet gevonden', burgerActie: 'Ga terug en probeer het opnieuw.' },
  // Contract, getPrognose 404 `belastingjaar`.
  geenPrognose: {
    title: 'Voor dit jaar kunnen we nog geen prognose maken.',
    burgerActie: 'Ga terug naar het begin.',
  },
  // Contract, getPrognose 404 `regelversie`.
  geenRegelversie: {
    title: 'Deze versie van de rekenregels kennen we niet',
    burgerActie: 'Kies een andere versie.',
  },
  // Contract, getPrognose and listRegelversies 503; spec, Shared states.
  berekeningNietBeschikbaar: {
    title: 'De berekening is nu niet beschikbaar',
    burgerActie: 'Probeer het over een paar minuten opnieuw.',
  },
  // Contract, getFeedbackUitdaging 503: the form fails closed when its key is not set.
  feedbackNietBeschikbaar: {
    title: 'Feedback is nu niet beschikbaar',
    burgerActie: 'Probeer het later opnieuw.',
  },
  // Contract, createFeedback 400.
  feedbackOngeldig: {
    title: 'Feedback niet goed ingevuld',
    burgerActie: 'Controleer wat u heeft ingevuld.',
  },
  // Contract, createFeedback 413.
  feedbackTeGroot: {
    title: 'Feedback is te groot',
    burgerActie: 'Verklein of verwijder een schermafbeelding.',
  },
  // Contract, createFeedback 429: the solution of the challenge is wrong or expired.
  feedbackNietGecontroleerd: {
    title: 'Controle niet gelukt',
    burgerActie: 'Probeer het opnieuw.',
  },
  // Contract, createFeedback 429: more than 10 messages in 15 minutes from one address.
  feedbackTeVaak: {
    title: 'Te veel feedback verstuurd',
    burgerActie: 'Wacht een kwartier en probeer het dan opnieuw.',
  },
  // Contract, addInkomsten 400.
  formulier: {
    title: 'Verplichte gegevens ontbreken',
    burgerActie: 'Controleer wat u heeft ingevuld.',
  },
};

/** Screen 2b, the messages per form field (spec 2b; contract, addInkomsten 400). */
export const FORMULIER = {
  brutoLeeg: 'Vul het bruto bedrag in.',
  geenBedrag: "Vul een bedrag in euro's in, bijvoorbeeld 5000 of 5000,50.",
  teVeelOntvangen: 'Het ontvangen bedrag kan niet hoger zijn dan het bedrag over heel 2026.',
  // NOT IN THE SPEC OR THE CONTRACT: proposed wording, pending the owner's decision. Modelled
  // on `Vul het bruto bedrag in.` and the field's label and radio options in spec 2b.
  naamLeeg: 'Vul de naam van de uitvoerder in.',
  lhkKiezen: 'Kies Ja, Nee of Weet ik niet.',
};
