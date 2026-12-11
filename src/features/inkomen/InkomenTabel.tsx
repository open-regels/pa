// The income per source on screen 4: one row per source, in the API's order, and a total row in
// the table's footer. Every amount is the API's (`perBron` and the totals of `inkomen`); nothing
// is added up here. An amount the API leaves out (a source that did not deliver it, under
// NIET_BEREKENBAAR) reads as the page's text for a missing value, never 0; without the API's
// total (NIET_BEREKENBAAR) there is no total row. The amount columns are right-aligned, the
// source column is not (Tabel's `getallen`). The texts are the page's, as props.
import type { Inkomen } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { Tabel } from '../../components/Tabel';
import { formatBedrag } from '../../lib/format';

export type InkomenTabelTeksten = {
  caption: string;
  kolommen: [bron: string, alOntvangen: string, nogVerwacht: string, heelJaar: string];
  totaal: string;
  /** For an amount the API did not send. */
  nietBekend: string;
};

type Props = { inkomen: Inkomen; tekst: InkomenTabelTeksten };

export function InkomenTabel({ inkomen, tekst }: Props) {
  const bedrag = (waarde: number | undefined) =>
    waarde === undefined ? tekst.nietBekend : formatBedrag(waarde);
  const rijen = inkomen.perBron.map((bron) => ({
    sleutel: bron.bronId,
    kop: bron.naam,
    cellen: [bedrag(bron.alOntvangen), bedrag(bron.nogVerwacht), bedrag(bron.heelJaar)],
  }));
  const totaal =
    inkomen.totaalBruto === undefined
      ? undefined
      : {
          sleutel: 'totaal',
          kop: tekst.totaal,
          cellen: [
            bedrag(inkomen.alOntvangen),
            bedrag(inkomen.nogVerwacht),
            bedrag(inkomen.totaalBruto),
          ],
        };
  return (
    <ContentCard>
      <Tabel
        caption={tekst.caption}
        kolommen={tekst.kolommen}
        rijen={rijen}
        totaal={totaal}
        getallen
      />
    </ContentCard>
  );
}
