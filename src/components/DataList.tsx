// Label and value pairs: side by side on desktop, the label above the value on mobile. Under the
// value a row can name where it comes from (`Bron: BRP · peildatum 31 augustus 2026`). Every row
// the page gives is shown, none is dropped (owner's decision of 11 December 2026, Task 25): for a
// value the source did not deliver, the page gives its own text (`Niet bekend`) and no source
// line, never 0 or "nee".
import type { ReactNode } from 'react';

import styles from './DataList.module.scss';

export type DataItem = { label: string; waarde: ReactNode; toelichting?: ReactNode };

export function DataList({ items }: { items: DataItem[] }) {
  return (
    <dl className={styles.lijst}>
      {items.map((item, index) => (
        <div key={`${index}-${item.label}`} className={styles.rij}>
          <dt className={styles.label}>{item.label}</dt>
          <dd className={styles.waarde}>
            <span>{item.waarde}</span>
            {item.toelichting !== undefined && (
              <span className={styles.toelichting}>{item.toelichting}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
