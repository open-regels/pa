// Screen 6b's table `Gebruikte gegevens`: every decision input of the trace (`spoor.invoer`), in
// the API's order, with its value, source, peildatum and kind. Everything is the API's; the page
// gives the texts, as props. An input of one income source names that source after its
// description, from the same response (`inkomen.perBron`), so the four sources' inputs can be told
// apart.
//
// The value is shown as the decision received it, only written for reading: a missing value
// (`null`) as the page's text for it, never 0 or "nee"; true and false as the page's yes and no; a
// number with a decimal comma and without a unit (the contract gives none); a calendar date in
// words; any other text (a code such as `JA` or `PENSIOEN`) as it is. An input the citizen gave
// has no source and may have no peildatum: those cells stay empty. No column holds only amounts,
// so nothing is right-aligned.
import type { Herkomst, SpoorInvoer } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { Tabel } from '../../components/Tabel';
import { formatDatum, formatGetal } from '../../lib/format';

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

// A calendar date as the API writes it (`YYYY-MM-DD`), to write it in words.
const KALENDERDATUM = /^\d{4}-\d{2}-\d{2}$/;

function waardeVan(waarde: SpoorInvoer['waarde'], tekst: GegevensTabelTeksten): string {
  if (waarde === null) return tekst.nietBekend;
  if (typeof waarde === 'boolean') return waarde ? tekst.ja : tekst.nee;
  if (typeof waarde === 'number') return formatGetal(waarde);
  return KALENDERDATUM.test(waarde) ? formatDatum(waarde) : waarde;
}

export function GegevensTabel({ invoer, bronnamen, tekst }: Props) {
  const rijen = invoer.map((gegeven, index) => {
    const bron = gegeven.bronId === undefined ? undefined : bronnamen.get(gegeven.bronId);
    return {
      sleutel: `${index}-${gegeven.gegeven}-${gegeven.bronId ?? ''}`,
      kop: bron === undefined ? gegeven.omschrijving : tekst.metBron(gegeven.omschrijving, bron),
      cellen: [
        waardeVan(gegeven.waarde, tekst),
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
