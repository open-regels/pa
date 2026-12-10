// A data table with a caption, column headers and a header cell per row; for breakdowns and the
// trace. With `verborgenBijschrift` the caption is for screen readers only (a visible heading
// already names the table); with `getallen` the data columns hold amounts: right-aligned, never
// broken. A `totaal` row goes in the table's footer. The wrapper scrolls sideways when the
// table is wider than its card.
import type { ReactNode } from 'react';

import styles from './Tabel.module.scss';

export type Rij = { sleutel: string; kop: ReactNode; cellen: ReactNode[] };

type Props = {
  caption: string;
  kolommen: string[];
  rijen: Rij[];
  totaal?: Rij;
  verborgenBijschrift?: boolean;
  getallen?: boolean;
};

export function Tabel({ caption, kolommen, rijen, totaal, verborgenBijschrift, getallen }: Props) {
  const getal = getallen ? styles.getal : undefined;
  const regel = (rij: Rij) => (
    <tr key={rij.sleutel}>
      <th scope="row">{rij.kop}</th>
      {rij.cellen.map((cel, index) => (
        <td key={index} className={getal}>
          {cel}
        </td>
      ))}
    </tr>
  );
  return (
    <div className={styles.omhulsel}>
      <table className={styles.tabel}>
        <caption className={verborgenBijschrift ? styles.verborgen : styles.caption}>
          {caption}
        </caption>
        <thead>
          <tr>
            {kolommen.map((kolom, index) => (
              <th key={kolom} scope="col" className={index > 0 ? getal : undefined}>
                {kolom}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{rijen.map(regel)}</tbody>
        {totaal && <tfoot className={styles.totaal}>{regel(totaal)}</tfoot>}
      </table>
    </div>
  );
}
