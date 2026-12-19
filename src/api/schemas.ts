// zod schemas for every response of the PA API, mirroring api/openapi.yaml (1.5.2): the same
// required fields, enums and nullable fields. Unknown fields are dropped, not refused, so
// additions the version policy allows do not break the pages. Every response is parsed before
// use. A value the contract leaves out stays undefined here: missing is never zero.
import { z } from 'zod';

// No compiled parsers: zod otherwise probes with `new Function('')` whether it may compile them,
// and under the strict CSP (no 'unsafe-eval') that probe is a CSP violation on every page
// (found by the walkthroughs' CSP check, Task 34). Set before the first schema is made.
z.config({ jitless: true });

const datum = z.iso.date();
const geheel = z.number().int();
/** An amount in euros, rounded to cents by the decision. */
const bedrag = z.number();

export const Herkomst = z.enum(['BRON', 'BURGER']);
export type Herkomst = z.infer<typeof Herkomst>;

export const LhkStatus = z.enum(['JA', 'NEE', 'ONBEKEND']);
export type LhkStatus = z.infer<typeof LhkStatus>;

export const Probleem = z.object({
  type: z.string(),
  title: z.string(),
  status: geheel,
  detail: z.string().optional(),
  instance: z.string().optional(),
  burgerActie: z.string(),
  fouten: z.array(z.object({ veld: z.string(), melding: z.string() })).optional(),
});
export type Probleem = z.infer<typeof Probleem>;
export type VeldFout = NonNullable<Probleem['fouten']>[number];

/** An ALTCHA challenge for the feedback form (acc only). The field names are ALTCHA's. */
export const AltchaUitdaging = z.object({
  algorithm: z.string(),
  challenge: z.string(),
  maxnumber: geheel.optional(),
  salt: z.string(),
  signature: z.string(),
});
export type AltchaUitdaging = z.infer<typeof AltchaUitdaging>;

/** The answer to `POST /feedback`: the number of the work item in GitLab. */
export const FeedbackOntvangen = z.object({ nummer: geheel });
export type FeedbackOntvangen = z.infer<typeof FeedbackOntvangen>;

/**
 * An absolute web address with a domain name: a parameter source may be http or https
 * (contract `url`, `format: uri`); an action's external page is https only (contract `Actie`).
 */
const webadres = (protocol: RegExp) => z.url({ protocol, hostname: z.regexes.domain });

/** A stand-in origin, to see where a path of this site leads. */
const DEZE_SITE = 'https://pa.invalid';

/**
 * A path of this site: it starts with `/`, holds no whitespace, control character or `\`, and
 * resolves to this site. A browser strips tab, CR and LF from an address and reads `\` as `/`,
 * so `/\t/example.org` or `/\example.org` would lead to another host (Task 32 review I1).
 */
const padOpDezeSite = () =>
  z.string().refine((pad) => {
    if (!pad.startsWith('/') || /[\s\\\p{Cc}]/u.test(pad)) return false;
    try {
      return new URL(pad, DEZE_SITE).origin === DEZE_SITE;
    } catch {
      return false;
    }
  });

/**
 * An action the API offers. Its `href` becomes a link (ActieKaart), so only a path of this site
 * or an absolute https address is kept (contract: a page of this site or an external page). Any
 * other value is dropped, and the action shows without its link; one bad address does not fail
 * the whole response (Task 32, as `ParameterBron`).
 */
export const Actie = z.object({
  type: z.string(),
  titel: z.string(),
  tekst: z.string(),
  linkTekst: z.string().optional(),
  href: z
    .union([padOpDezeSite(), webadres(/^https$/)])
    .optional()
    .catch(undefined),
});
export type Actie = z.infer<typeof Actie>;

export const Uitleg = z.object({ code: z.string(), tekst: z.string() });
export type Uitleg = z.infer<typeof Uitleg>;

export const Reden = z.object({
  code: z.string(),
  bronId: z.string().optional(),
  tekst: z.string(),
});
export type Reden = z.infer<typeof Reden>;

export const Gegeven = z.object({
  waarde: z.union([z.string(), z.number(), z.boolean()]),
  bron: z.string(),
  peildatum: datum,
});
export type Gegeven = z.infer<typeof Gegeven>;

export const Persoon = z.object({
  id: z.string(),
  geboortedatum: Gegeven.optional(),
  aowIngangsdatum: Gegeven.optional(),
  fiscalePartner: Gegeven.optional(),
  fiscaleWoonplaats: Gegeven.optional(),
});
export type Persoon = z.infer<typeof Persoon>;

/** Screen 1b. */
export const Situatie = z.object({
  persoon: Persoon,
  uitlegBeschikbaar: z.boolean(),
  binnenScope: z.boolean().optional(),
  uitleg: z.array(Uitleg),
  acties: z.array(Actie),
});
export type Situatie = z.infer<typeof Situatie>;

/** One income source (screen 2); also the answer to adding a lijfrente (2b). */
export const Bron = z.object({
  id: z.string(),
  type: z.enum(['AOW', 'PENSIOEN', 'LIJFRENTE', 'LOON']),
  naam: z.string(),
  uitvoerder: z.string(),
  heelJaar: bedrag,
  alOntvangen: bedrag,
  nogVerwacht: bedrag,
  ingehoudenLh: bedrag.optional(),
  ingehoudenZvw: bedrag.optional(),
  bron: z.string().optional(),
  peildatum: datum,
  validatiestatus: z.enum(['ACTUEEL', 'ONVOLLEDIG', 'DOOR_U_OPGEGEVEN']),
  herkomst: Herkomst,
  ontbrekend: z.array(Reden),
});
export type Bron = z.infer<typeof Bron>;

/** Screen 2. */
export const Inkomsten = z.object({
  bronnen: z.array(Bron),
  totaalBruto: bedrag,
  compleetBevestigd: z.boolean(),
  acties: z.array(Actie),
});
export type Inkomsten = z.infer<typeof Inkomsten>;

/** The request body of screen 2b: amounts as typed; the API parses them. */
export const NieuweLijfrente = z.object({
  naam: z.string(),
  brutoJaar: z.string(),
  alOntvangen: z.string(),
  ingehoudenLh: z.string(),
  ingehoudenZvw: z.string(),
  lhkStatus: LhkStatus,
});
export type NieuweLijfrente = z.infer<typeof NieuweLijfrente>;

export const LhkRij = z.object({
  bronId: z.string(),
  naam: z.string(),
  uitvoerder: z.string(),
  status: LhkStatus,
  herkomst: Herkomst,
  peildatum: datum.optional(),
  tekst: z.string().optional(),
});
export type LhkRij = z.infer<typeof LhkRij>;

/** Rule F11. Without the rule engine only `tekst` is given: unknown is never false. */
export const Signaal = z.object({
  meervoudigeLoonheffingskorting: z.boolean().optional(),
  tekst: z.string().optional(),
  aanvulling: z.string().optional(),
});
export type Signaal = z.infer<typeof Signaal>;

/** Screen 3. */
export const Loonheffingskorting = z.object({
  uitlegBeschikbaar: z.boolean(),
  rijen: z.array(LhkRij),
  signaal: Signaal,
});
export type Loonheffingskorting = z.infer<typeof Loonheffingskorting>;

/** Rule F12. */
export const Status = z.object({
  code: z.enum(['BEREKEND', 'INDICATIEF', 'NIET_BEREKENBAAR']),
  redenen: z.array(Reden),
  ontbrekend: z.array(Reden),
});
export type Status = z.infer<typeof Status>;

export const InkomenPerBron = z.object({
  bronId: z.string(),
  naam: z.string(),
  alOntvangen: bedrag.optional(),
  nogVerwacht: bedrag.optional(),
  heelJaar: bedrag.optional(),
});
export type InkomenPerBron = z.infer<typeof InkomenPerBron>;

/** Screen 4. The totals are left out under NIET_BEREKENBAAR. */
export const Inkomen = z.object({
  peildatum: datum,
  totaalBruto: bedrag.optional(),
  alOntvangen: bedrag.optional(),
  nogVerwacht: bedrag.optional(),
  verzamelinkomen: bedrag.optional(),
  perBron: z.array(InkomenPerBron),
});
export type Inkomen = z.infer<typeof Inkomen>;

export const Saldo = z.object({
  soort: z.enum(['BIJBETALEN', 'TERUGKRIJGEN', 'NIHIL']),
  bedrag,
});
export type Saldo = z.infer<typeof Saldo>;

/** A row of the breakdown. `bedrag` is null when it is not known (D22), never 0. */
export const OpbouwRegel = z.object({
  code: z.enum([
    'BELASTING_EN_PREMIES',
    'HEFFINGSKORTINGEN',
    'BIJDRAGE_ZVW',
    'INGEHOUDEN',
    'VOORLOPIGE_AANSLAG',
    'SALDO',
  ]),
  label: z.string(),
  bedrag: bedrag.nullable(),
});
export type OpbouwRegel = z.infer<typeof OpbouwRegel>;

/** Scenario A, B or C. Simulations only; amounts are left out under NIET_BEREKENBAAR. */
export const Scenario = z.object({
  code: z.enum(['A', 'B', 'C']),
  soort: z.enum(['REFERENTIE', 'SIMULATIE']),
  titel: z.string(),
  tekst: z.string().optional(),
  instantie: z.string().optional(),
  extraInhoudingPerMaand: z.number().optional(),
  extraInhoudingSoort: z.enum(['MEER', 'MINDER', 'GEEN']).optional(),
  extraInhoudingBedrag: z.number().optional(),
  voorlopigeAanslag: bedrag.optional(),
  termijnen: geheel.optional(),
  termijnbedrag: bedrag.optional(),
  laatsteTermijn: bedrag.optional(),
  saldo: Saldo.optional(),
  nietMeegerekend: z.array(Reden).optional(),
});
export type Scenario = z.infer<typeof Scenario>;

export const KeuzeInstantie = z.object({
  bronId: z.string(),
  naam: z.string(),
  standaard: z.boolean(),
});
export type KeuzeInstantie = z.infer<typeof KeuzeInstantie>;

/**
 * A source of a parameter value. Screen 6b makes `url` a link, so only an absolute http(s)
 * address is kept (contract: `format: uri`). Any other value, such as a `javascript:` address,
 * is dropped, so the source shows as plain text; one bad address does not fail the whole forecast
 * and with it screens 4 to 8 (Task 30 review, M3).
 */
export const ParameterBron = z.object({
  code: z.string(),
  titel: z.string(),
  url: webadres(/^https?$/)
    .optional()
    .catch(undefined),
});
export type ParameterBron = z.infer<typeof ParameterBron>;

export const ParameterWaarde = z.object({
  code: z.string(),
  naam: z.string(),
  waarde: z.number(),
  eenheid: z.enum(['EURO', 'PROCENT']),
  bronnen: z.array(ParameterBron),
  status: z.enum(['UIT_HET_ONTWERP', 'TE_BEVESTIGEN']),
});
export type ParameterWaarde = z.infer<typeof ParameterWaarde>;

/** How a trace input's value is read (contract 1.3.0). */
export const Eenheid = z.enum(['EURO', 'DATUM', 'JAAR', 'JA_NEE', 'LAND', 'CODE', 'TEKST']);
export type Eenheid = z.infer<typeof Eenheid>;

/**
 * One decision input. `waarde` is null when the input is missing, never 0; `eenheid` says how to
 * read it, and `waardeTekst` is the API's words for a coded value.
 */
export const SpoorInvoer = z.object({
  gegeven: z.string(),
  omschrijving: z.string(),
  bronId: z.string().optional(),
  waarde: z.union([z.string(), z.number(), z.boolean()]).nullable(),
  eenheid: Eenheid,
  waardeTekst: z.string().optional(),
  bron: z.string().optional(),
  herkomst: Herkomst,
  peildatum: datum.optional(),
});
export type SpoorInvoer = z.infer<typeof SpoorInvoer>;

export const Tussenresultaat = z.object({
  regel: z.string(),
  beslissing: z.string(),
  omschrijving: z.string(),
  grondslag: z.string(),
  uitkomstTekst: z.string(),
  uitkomst: z.record(z.string(), z.unknown()).nullable(),
});
export type Tussenresultaat = z.infer<typeof Tussenresultaat>;

/** The trace (screen 6b). */
export const Spoor = z.object({
  berekeningId: z.string(),
  berekendOp: z.iso.datetime({ offset: true }),
  belastingjaar: geheel,
  regelversie: z.object({
    beslissing: z.string(),
    nummer: z.string(),
    huidig: z.boolean(),
    fictief: z.boolean(),
    versie: geheel,
    definitieId: z.string(),
  }),
  parameterset: z.object({
    id: z.string(),
    bevestigd: z.boolean(),
    waarden: z.array(ParameterWaarde),
  }),
  invoer: z.array(SpoorInvoer),
  tussenresultaten: z.array(Tussenresultaat),
  status: Status,
});
export type Spoor = z.infer<typeof Spoor>;

/** A published version of the rules (screen 6c). Its amounts must not be used when `fictief`. */
export const Regelversie = z.object({
  nummer: z.string(),
  huidig: z.boolean(),
  gepubliceerdOp: z.iso.date(),
  wijziging: z.string().optional(),
  fictief: z.boolean(),
});
export type Regelversie = z.infer<typeof Regelversie>;

/** Screen 6c: the published versions, the newest first. */
export const Regelversies = z.object({ versies: z.array(Regelversie).min(1) });
export type Regelversies = z.infer<typeof Regelversies>;

/** Screens 4 to 8. `prognose` is left out under NIET_BEREKENBAAR. */
export const Prognose = z.object({
  belastingjaar: geheel,
  status: Status,
  inkomen: Inkomen,
  prognose: z
    .object({
      saldo: Saldo,
      jaarheffing: bedrag,
      opbouw: z.array(OpbouwRegel),
      // In a forecast the decision always gave the signal of rule F11.
      signaal: Signaal.extend({ meervoudigeLoonheffingskorting: z.boolean() }),
    })
    .optional(),
  uitleg: z.array(Uitleg),
  scenarios: z.array(Scenario),
  keuzeInstanties: z.array(KeuzeInstantie),
  acties: z.array(Actie),
  spoor: Spoor,
});
export type Prognose = z.infer<typeof Prognose>;
