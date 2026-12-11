// A data table with a caption, column headers and a header cell per row; for breakdowns and the
// trace. With `verborgenBijschrift` the caption is for screen readers only (a visible heading
// already names the table); with `getallen` the data columns hold amounts: right-aligned, never
// broken, while the first column (the row headers) stays left-aligned. `getallen` can also name
// the columns that hold amounts or percentages, by their index in `kolommen` (the row headers'
// column is 0), when the other columns hold text (screen 6b's parameters). A table of amounts
// throughout keeps its row headers on one line; a table with text columns lets them wrap. A `totaal` row goes in the
// table's footer. With `kopVerborgen` the column headers are for screen readers only (a table
// that looks as its wireframe, without a header row): they stay real `th scope="col"` cells in
// the accessibility tree; only their text is hidden visually and the row takes no space.
//
// The wrapper scrolls sideways when the table is wider than its card (screen 4's four columns on
// a phone). Only then is it a Tab stop, a region named by the caption, so it can be scrolled with
// the keyboard (WCAG 2.1.1; axe `scrollable-region-focusable`); a table that fits adds no Tab
// stop. The wrapper is measured after rendering and whenever its size changes.
import type { ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';

import styles from './Tabel.module.scss';

export type Rij = { sleutel: string; kop: ReactNode; cellen: ReactNode[] };

type Props = {
  caption: string;
  kolommen: string[];
  rijen: Rij[];
  totaal?: Rij;
  verborgenBijschrift?: boolean;
  /** Every data column (`true`), or the indexes in `kolommen` of the columns with numbers. */
  getallen?: boolean | readonly number[];
  kopVerborgen?: boolean;
};

/** Whether the element is wider inside than it shows, kept up to date while its size changes. */
function useScrollt() {
  const ref = useRef<HTMLDivElement>(null);
  const [scrollt, setScrollt] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const meet = () => setScrollt(element.scrollWidth > element.clientWidth);
    meet();
    if (typeof ResizeObserver === 'undefined') return;
    const waarnemer = new ResizeObserver(meet);
    waarnemer.observe(element);
    if (element.firstElementChild) waarnemer.observe(element.firstElementChild);
    return () => waarnemer.disconnect();
  }, []);
  return [ref, scrollt] as const;
}

export function Tabel({
  caption,
  kolommen,
  rijen,
  totaal,
  verborgenBijschrift,
  getallen,
  kopVerborgen,
}: Props) {
  const isGetal = (kolom: number) =>
    getallen === true ? kolom > 0 : Array.isArray(getallen) && getallen.includes(kolom);
  const getal = (kolom: number) => (isGetal(kolom) ? styles.getal : undefined);
  // Only a table of amounts throughout keeps its row headers on one line (screens 4 and 5): with
  // text columns beside them (screen 6b's parameters) long names wrap, or the table overflows its
  // card on a desktop (owner's visual check, 11 December 2026).
  const metGetallen = getallen === true;
  const captionId = useId();
  const [omhulsel, scrollt] = useScrollt();
  const regel = (rij: Rij) => (
    <tr key={rij.sleutel}>
      <th scope="row">{rij.kop}</th>
      {rij.cellen.map((cel, index) => (
        <td key={index} className={getal(index + 1)}>
          {cel}
        </td>
      ))}
    </tr>
  );
  return (
    <div
      ref={omhulsel}
      className={styles.omhulsel}
      {...(scrollt ? { role: 'region', 'aria-labelledby': captionId, tabIndex: 0 } : {})}
    >
      <table className={metGetallen ? `${styles.tabel} ${styles.metGetallen}` : styles.tabel}>
        <caption id={captionId} className={verborgenBijschrift ? styles.verborgen : styles.caption}>
          {caption}
        </caption>
        <thead className={kopVerborgen ? styles.kopVerborgen : undefined}>
          <tr>
            {kolommen.map((kolom, index) => (
              <th key={kolom} scope="col" className={getal(index)}>
                {kopVerborgen ? <span className={styles.verborgen}>{kolom}</span> : kolom}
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
