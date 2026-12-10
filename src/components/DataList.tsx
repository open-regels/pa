// Label and value pairs: side by side on desktop, the label above the value on mobile. Under the
// value a row can name where it comes from (`Bron: BRP · peildatum 31 augustus 2026`). A row
// whose value the API did not send is left out, never shown as 0 or "nee".
import type { ReactNode } from 'react';

import styles from './DataList.module.scss';

export type DataItem = { label: string; waarde: ReactNode; toelichting?: ReactNode };

export function DataList({ items }: { items: DataItem[] }) {
  return (
    <dl className={styles.lijst}>
      {items
        .filter((item) => item.waarde !== undefined && item.waarde !== null && item.waarde !== '')
        .map((item, index) => (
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
