// Turns the gathered data (`Gegevens`, api/src/sources/gegevens.js) into the inputs of the
// decision `pa_prognose_2026`: the four contexts persoon, bronnen, aanslag and context (spec,
// "The model"), and into Operaton variables (dmn/README.md, "Passing inputs").
//
// Nothing is decided here: values are copied as they are, a missing value stays `null`
// (never 0), and the display names of a source (`naam`, `uitvoerder`) are left out because
// the decision does not use them.
//
// Payer ids (`inhoudingsplichtigeId`, D09) are replaced by an alias for this calculation:
// `P1`, `P2` and so on, numbered over the sources sorted by `bronId`. Sources with the same
// payer get the same alias, so F09 still sees them as one payer; it only compares ids. The
// real id never leaves this module: not to the decision, the hash or the trace.
const BURGEROPGAVE = 'Burgeropgave';
const WEERGAVE_VELDEN = new Set(['naam', 'uitvoerder']);

const zonderWeergave = (bron) =>
  Object.fromEntries(Object.entries(bron).filter(([veld]) => !WEERGAVE_VELDEN.has(veld)));

/** Per real payer id, its alias for this calculation. A missing id stays without alias. */
function payerAliassen(bronnen) {
  const aliassen = new Map();
  const opBronId = [...bronnen].sort((a, b) =>
    a.bronId < b.bronId ? -1 : a.bronId > b.bronId ? 1 : 0
  );
  for (const { inhoudingsplichtigeId: id } of opBronId) {
    if (id !== null && id !== undefined && !aliassen.has(id)) {
      aliassen.set(id, `P${aliassen.size + 1}`);
    }
  }
  return aliassen;
}

/**
 * The data with the citizen's choice of the scenario B instance in `context` and in the
 * origin map. Without a choice the data is returned as it is.
 */
export function metInstantie(gegevens, { instantie } = {}) {
  if (instantie === undefined) return gegevens;
  const pad = 'context.scenarioBInstantie';
  return {
    ...gegevens,
    context: { ...gegevens.context, scenarioBInstantie: instantie },
    herkomst: {
      ...gegevens.herkomst,
      [pad]: {
        waarde: instantie,
        bron: BURGEROPGAVE,
        peildatum: gegevens.context.peildatum,
        herkomst: 'BURGER',
      },
    },
  };
}

/**
 * The decision inputs as plain values: `{ persoon, bronnen, aanslag, context }`, with payer
 * ids replaced by their aliases.
 */
export function toInvoer(gegevens, { instantie } = {}) {
  const { persoon, bronnen, aanslag, context } = metInstantie(gegevens, { instantie });
  const aliassen = payerAliassen(bronnen);
  return structuredClone({
    persoon,
    bronnen: bronnen.map((bron) => ({
      ...zonderWeergave(bron),
      inhoudingsplichtigeId: aliassen.get(bron.inhoudingsplichtigeId) ?? null,
    })),
    aanslag,
    context,
  });
}

/** Plain decision inputs as Operaton variables: each context or list as a `Json` variable. */
export function alsVariabelen(invoer) {
  return Object.fromEntries(
    Object.entries(invoer).map(([naam, waarde]) => [
      naam,
      { type: 'Json', value: JSON.stringify(waarde) },
    ])
  );
}

/** The decision inputs of the gathered data as Operaton variables. */
export function toVariables(gegevens, opties = {}) {
  return alsVariabelen(toInvoer(gegevens, opties));
}
