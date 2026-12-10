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
export const euro = (bedrag) =>
  (Number.isInteger(bedrag) ? heleEuros : metCenten).format(bedrag).replace(/\s/g, ' ');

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
 * examples; spec, lhk-onbekend). Used by getPrognose (plan Task 12).
 */
export const REDENEN = {
  PARAMETERS_TE_BEVESTIGEN: () =>
    'De bedragen en percentages voor 2026 moet de Belastingdienst nog bevestigen.',
  BURGEROPGAVE: () =>
    'U hebt de lijfrente zelf opgegeven. Die gegevens komen niet van de uitvoerder.',
  LHK_ONBEKEND: (uitvoerder) =>
    `Bij ${uitvoerder} weten we niet of de loonheffingskorting aanstaat.`,
};
export const ONTBREKEND = {
  D14: (uitvoerder) => `${uitvoerder} heeft niet doorgegeven hoeveel loonheffing is ingehouden.`,
};

/**
 * The actions a page may offer, by type (contract `Actie`). `inkomsten-toevoegen` is screen
 * 2's; the others are the forecast's (plan Task 12), with the contract's texts and links.
 */
export const ACTIES = {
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
  'vraag-ontbrekende-gegevens-op': (uitvoerder) => ({
    type: 'vraag-ontbrekende-gegevens-op',
    titel: 'Vraag de ontbrekende gegevens op',
    tekst: `Vraag ${uitvoerder} om een uitkeringsspecificatie. Daar staat op hoeveel loonheffing is ingehouden. Bereken daarna opnieuw.`,
  }),
  'bereken-later-opnieuw': () => ({
    type: 'bereken-later-opnieuw',
    titel: 'Bereken later opnieuw',
    tekst:
      'Nieuwe brongegevens kunnen uw prognose veranderen. Kom terug als u een nieuwe uitkeringsspecificatie krijgt.',
  }),
};

/** Problems (contract `Probleem`): title and what the citizen can do. */
export const PROBLEMEN = {
  // Contract, components/responses/BadRequest.
  onleesbaar: { title: 'Aanvraag niet leesbaar', burgerActie: 'Ga terug en probeer het opnieuw.' },
  // Contract, setLoonheffingskorting 404.
  nietGevonden: { title: 'Niet gevonden', burgerActie: 'Ga terug en probeer het opnieuw.' },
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
