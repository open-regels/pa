// Screen 2 and 2b: the income sources for 2026 (GET /inkomsten), adding a self-declared
// lijfrente (POST /inkomsten) and confirming the list (POST /inkomsten/bevestiging).
//
// The list shows the sources as delivered. An amount a source did not deliver is left out and
// named in `ontbrekend`, never shown as 0. `validatiestatus` says where a card's data stands:
// added by the citizen, missing an amount it shows, or complete at the peildatum. None of
// this needs the rule engine, so the list works when Operaton is down. Everything added is
// kept in the tab's sandbox only; nothing is sent to a payer or the Belastingdienst.
import { json, ProblemError } from '../core/http.js';
import { ACTIES, bronNaam, FORMULIER, ONTBREEKT_OP_KAART, PROBLEMEN } from '../mock/teksten.js';
import { BELASTINGJAAR } from '../mock/scenarios.js';
import { verzamelGegevens } from '../sources/gegevens.js';
import { leesBedrag } from './bedrag.js';
import { leesAanvraag, onleesbaar, ruimteVan } from './gedeeld.js';

/** At most this many lijfrentes per tab and scenario (Task 9 review). */
export const MAX_LIJFRENTES = 10;

const MAX_NAAM = 200;
const LHK_STATUSSEN = ['JA', 'NEE', 'ONBEKEND'];
const VELDEN = ['naam', 'brutoJaar', 'alOntvangen', 'ingehoudenLh', 'ingehoudenZvw', 'lhkStatus'];

// The amounts a card shows that a source may fail to deliver, by data item code.
const ONTBREKEND_MOGELIJK = [
  ['ingehoudenLh', 'D14'],
  ['ingehoudenZvw', 'D15'],
];

const euros = (centen) => centen / 100;
const centen = (bedrag) => Math.round(bedrag * 100);

function ontbrekendVan(bron) {
  return ONTBREKEND_MOGELIJK.filter(([veld]) => bron[veld] === null).map(([, code]) => {
    if (!Object.hasOwn(ONTBREEKT_OP_KAART, code))
      throw new Error(`No text for missing item ${code}`);
    return { code, bronId: bron.bronId, tekst: ONTBREEKT_OP_KAART[code]() };
  });
}

// Screen 2 lists the sources as found, before F09's deduplication. Its amounts describe that
// list: per card what the source delivered, and below it the sum of the cards shown. They are
// not the forecast's income: that is F04's (`F04.bronnen[].heelJaar`, `F04.totaalBruto`), which
// screens 4 and 6 show and which can differ once F09 drops a duplicate record (owner ruling,
// plan Task 11).
//
// Sums in cents, so 0.1 + 0.2 stays 0.3. Both parts are source values; a part that is
// missing cannot be summed and is not taken as 0.
function heelJaarVan(bron) {
  if (bron.brutoGerealiseerd === null || bron.brutoVerwacht === null) {
    throw new Error(`Source ${bron.bronId} lacks its gross amounts`);
  }
  return euros(centen(bron.brutoGerealiseerd) + centen(bron.brutoVerwacht));
}

/** One gathered source as the page shows it (contract `Bron`); never its payer id. */
export function naarBron(bron, herkomst) {
  const ontbrekend = ontbrekendVan(bron);
  const kaart = {
    id: bron.bronId,
    type: bron.type,
    naam: bron.naam,
    uitvoerder: bron.uitvoerder,
    heelJaar: heelJaarVan(bron),
    alOntvangen: bron.brutoGerealiseerd,
    nogVerwacht: bron.brutoVerwacht,
  };
  for (const veld of ['ingehoudenLh', 'ingehoudenZvw']) {
    if (bron[veld] !== null) kaart[veld] = bron[veld];
  }
  // The source's name: only for what a source delivered, not for what the citizen added.
  if (bron.herkomst === 'BRON') kaart.bron = herkomst[`bronnen[${bron.bronId}].type`].bron;
  kaart.peildatum = bron.peildatum;
  if (bron.herkomst === 'BURGER') kaart.validatiestatus = 'DOOR_U_OPGEGEVEN';
  else kaart.validatiestatus = ontbrekend.length > 0 ? 'ONVOLLEDIG' : 'ACTUEEL';
  kaart.herkomst = bron.herkomst;
  kaart.ontbrekend = ontbrekend;
  return kaart;
}

export function createInkomsten({ store }) {
  async function listInkomsten(request, env) {
    const { scenario, sessie } = ruimteVan(request, env);
    const sandbox = store.lees(sessie, scenario);
    const { bronnen, herkomst } = await verzamelGegevens(scenario, sandbox);
    const kaarten = bronnen.map((bron) => naarBron(bron, herkomst));
    // The sum of the listed cards, not F04's total (see heelJaarVan).
    const totaal = kaarten.reduce((som, kaart) => som + centen(kaart.heelJaar), 0);
    return json(200, {
      bronnen: kaarten,
      totaalBruto: euros(totaal),
      compleetBevestigd: sandbox.compleetBevestigd,
      // The card stays after a lijfrente is added, so a second one can be added (spec 2).
      acties: [ACTIES['inkomsten-toevoegen']()],
    });
  }

  async function addInkomsten(request, env) {
    const { scenario, sessie } = ruimteVan(request, env);
    const invoer = leesLijfrente(request.body);
    if (store.lees(sessie, scenario).lijfrentes.length >= MAX_LIJFRENTES) {
      // No copy for this in the spec or contract: the contract's generic 400.
      throw onleesbaar();
    }
    const { bronId } = store.voegLijfrenteToe(sessie, scenario, invoer);
    const { bronnen, herkomst } = await verzamelGegevens(scenario, store.lees(sessie, scenario));
    return json(
      201,
      naarBron(
        bronnen.find((bron) => bron.bronId === bronId),
        herkomst
      )
    );
  }

  async function bevestigInkomsten(request, env) {
    const { scenario, sessie } = ruimteVan(request, env);
    store.bevestigCompleet(sessie, scenario);
    return { status: 204, headers: {}, body: undefined };
  }

  return { listInkomsten, addInkomsten, bevestigInkomsten };
}

// A field that is absent, null or blank is empty; a field of another type than the contract's
// cannot come from the form and makes the request unreadable.
const isLeeg = (waarde) => waarde === undefined || waarde === null || waarde === '';

/**
 * The lijfrente as the citizen typed it, read and checked. Throws a 400 with a message per
 * field (contract, addInkomsten 400), or the generic 400 for a request the form cannot send.
 * Returns what the sandbox keeps, in the source data's terms.
 */
export function leesLijfrente(body) {
  const aanvraag = leesAanvraag(body, VELDEN);
  for (const veld of VELDEN) {
    if (!isLeeg(aanvraag[veld]) && typeof aanvraag[veld] !== 'string') throw onleesbaar();
  }
  if (typeof aanvraag.naam === 'string' && aanvraag.naam.length > MAX_NAAM) throw onleesbaar();

  const fouten = [];
  const fout = (veld, melding) => fouten.push({ veld, melding });

  const naam = (aanvraag.naam ?? '').trim();
  if (naam === '') fout('naam', FORMULIER.naamLeeg);

  const bedragen = {};
  for (const veld of ['brutoJaar', 'alOntvangen', 'ingehoudenLh', 'ingehoudenZvw']) {
    const gelezen = leesBedrag(aanvraag[veld]);
    if ('centen' in gelezen) bedragen[veld] = gelezen.centen;
    else if (gelezen.fout === 'leeg' && veld === 'brutoJaar') fout(veld, FORMULIER.brutoLeeg);
    else fout(veld, FORMULIER.geenBedrag);
    // Input consistency, not a tax rule: part of the year cannot exceed the whole year.
    if (
      veld === 'alOntvangen' &&
      bedragen.brutoJaar !== undefined &&
      bedragen.alOntvangen !== undefined &&
      bedragen.alOntvangen > bedragen.brutoJaar
    ) {
      fout(veld, FORMULIER.teVeelOntvangen);
    }
  }

  if (!LHK_STATUSSEN.includes(aanvraag.lhkStatus)) fout('lhkStatus', FORMULIER.lhkKiezen);

  if (fouten.length > 0) {
    const { title, burgerActie } = PROBLEMEN.formulier;
    throw new ProblemError(400, title, undefined, burgerActie, fouten);
  }

  return {
    naam: bronNaam('LIJFRENTE', naam),
    uitvoerder: naam,
    lhkStatus: aanvraag.lhkStatus,
    // The citizen gives the amounts for all of 2026, so the period they cover starts on
    // 1 January (D07, required). A lijfrente pays monthly with no end in 2026 and no holiday
    // allowance (spec O1): no end date (D08 does not apply) and no special payments (D13, a
    // known 0, not a missing value). Controller ruling on Task 11; an input for Task 16.
    ingangsdatum: `${BELASTINGJAAR}-01-01`,
    einddatum: null,
    bijzondereUitkeringen: 0,
    brutoGerealiseerd: euros(bedragen.alOntvangen),
    brutoVerwacht: euros(bedragen.brutoJaar - bedragen.alOntvangen),
    ingehoudenLh: euros(bedragen.ingehoudenLh),
    ingehoudenZvw: euros(bedragen.ingehoudenZvw),
  };
}
