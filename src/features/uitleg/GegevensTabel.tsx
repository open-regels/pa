// Screen 6b's table `Gebruikte gegevens`: every decision input of the trace (`spoor.invoer`), in
// the API's order, with its value, source, peildatum and kind. Everything is the API's; the page
// gives the texts, as props. An input of one income source names that source after its
// description, from the same response (`inkomen.perBron`), so the four sources' inputs can be told
// apart.
//
// The value is shown as the API says to read it (contract 1.3.0, Task 30a): the API's words
// (`waardeTekst`) where it gives them, such as `Pensioen` for `PENSIOEN`, `Niet gekozen` for no
// scenario B instance or `Geen einddatum` for an open-ended relation; otherwise a missing value
// (`null`) as the page's text for it, never 0 or "nee", and any other value written by its unit
// (`eenheid`): an amount in euros, a date in words, a year as it is, yes and no as the page's
// words, a country by its name, a code or text as it is. The unit is the API's knowledge, never
// guessed from the value; a value that does not fit its unit is shown as it is. An input the
// citizen gave has no source and may have no peildatum: those cells stay empty. No column holds
// only amounts, so nothing is right-aligned.
import type { Eenheid, Herkomst, SpoorInvoer } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { Tabel } from '../../components/Tabel';
import { formatBedrag, formatDatum, formatGetal, formatLand } from '../../lib/format';

export type GegevensTabelTeksten = {
  caption: string;
  kolommen: [gegeven: string, waarde: string, bron: string, peildatum: string, soort: string];
  /** The kind of each origin: `Brongegeven`, `Door u opgegeven`. */
  soort: Record<Herkomst, string>;
  /** An input of one income source: its description and the source's name. */
  metBron: (omschrijving: string, bron: string) => string;
  /** For a value the decision did not get. */
  nietBekend: string;
  ja: string;
  nee: string;
};

type Props = {
  invoer: SpoorInvoer[];
  /** The name of each income source, by `bronId`. */
  bronnamen: ReadonlyMap<string, string>;
  tekst: GegevensTabelTeksten;
};

type Waarde = NonNullable<SpoorInvoer['waarde']>;

/** A value as it is, when it does not fit its unit: never a guess. */
const zoals = (waarde: Waarde): string =>
  typeof waarde === 'number' ? formatGetal(waarde) : String(waarde);

/** How each unit is written. Exhaustive: a new unit in the contract fails the typecheck here. */
const SCHRIJF: Record<Eenheid, (waarde: Waarde, tekst: GegevensTabelTeksten) => string> = {
  EURO: (waarde) => (typeof waarde === 'number' ? formatBedrag(waarde) : zoals(waarde)),
  // A validity check, not shape guessing: a string that is no date is shown as it is, rather
  // than failing the table (Intl throws on an invalid date).
  DATUM: (waarde) =>
    typeof waarde === 'string' && !Number.isNaN(Date.parse(`${waarde}T00:00:00Z`))
      ? formatDatum(waarde)
      : zoals(waarde),
  JAAR: zoals,
  JA_NEE: (waarde, tekst) =>
    typeof waarde === 'boolean' ? (waarde ? tekst.ja : tekst.nee) : zoals(waarde),
  LAND: (waarde) => (typeof waarde === 'string' ? formatLand(waarde) : zoals(waarde)),
  CODE: zoals,
  TEKST: zoals,
};

function waardeVan(gegeven: SpoorInvoer, tekst: GegevensTabelTeksten): string {
  if (gegeven.waardeTekst !== undefined) return gegeven.waardeTekst;
  if (gegeven.waarde === null) return tekst.nietBekend;
  return SCHRIJF[gegeven.eenheid](gegeven.waarde, tekst);
}

export function GegevensTabel({ invoer, bronnamen, tekst }: Props) {
  const rijen = invoer.map((gegeven, index) => {
    const bron = gegeven.bronId === undefined ? undefined : bronnamen.get(gegeven.bronId);
    return {
      sleutel: `${index}-${gegeven.gegeven}-${gegeven.bronId ?? ''}`,
      kop: bron === undefined ? gegeven.omschrijving : tekst.metBron(gegeven.omschrijving, bron),
      cellen: [
        waardeVan(gegeven, tekst),
        gegeven.bron ?? '',
        gegeven.peildatum === undefined ? '' : formatDatum(gegeven.peildatum),
        tekst.soort[gegeven.herkomst],
      ],
    };
  });
  return (
    <ContentCard>
      <Tabel caption={tekst.caption} kolommen={tekst.kolommen} rijen={rijen} />
    </ContentCard>
  );
}
