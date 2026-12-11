// The breakdown of the expected balance on screen 5: one row per row of the API's `opbouw`, in
// its order, each with the API's label and amount; the balance row (`SALDO`) is the table's total
// row. A deduction's minus sign is the sign of the API's amount (contract, OpbouwRegel: "A
// deduction has a negative amount"); the page never signs a row by what it means. Zero is written
// without a sign (`€ 0,00`). Every amount with cents. An amount the API gives as null (an unknown
// provisional assessment, D22) reads as the page's text for a missing value, never 0. The amount
// column is right-aligned (Tabel's `getallen`). The column headers are for screen readers only,
// so the table looks as in wireframe 05 (owner's decision of 11 December 2026, Task 29). The texts
// are the page's, as props.
import type { OpbouwRegel } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { type Rij, Tabel } from '../../components/Tabel';
import { formatBedrag } from '../../lib/format';

export type OpbouwTabelTeksten = {
  caption: string;
  kolommen: [onderdeel: string, bedrag: string];
  /** For an amount the API gives as null. */
  nietBekend: string;
};

type Props = { opbouw: OpbouwRegel[]; tekst: OpbouwTabelTeksten };

export function OpbouwTabel({ opbouw, tekst }: Props) {
  const rij = (regel: OpbouwRegel): Rij => ({
    sleutel: regel.code,
    kop: regel.label,
    cellen: [
      regel.bedrag === null ? tekst.nietBekend : formatBedrag(regel.bedrag, { centen: true }),
    ],
  });
  const saldo = opbouw.find((regel) => regel.code === 'SALDO');
  return (
    <ContentCard>
      <Tabel
        caption={tekst.caption}
        kolommen={tekst.kolommen}
        rijen={opbouw.filter((regel) => regel.code !== 'SALDO').map(rij)}
        totaal={saldo && rij(saldo)}
        getallen
        kopVerborgen
      />
    </ContentCard>
  );
}
