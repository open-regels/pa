// The content column every page renders in: the one `main`, the skip link's target. It takes
// focus from the skip link only (tabIndex -1), so it is not a stop in the tab order.
import type { ReactNode } from 'react';

import styles from './Hoofdinhoud.module.scss';

/** The id the skip link points at. */
export const INHOUD_ID = 'inhoud';

export function Hoofdinhoud({ children }: { children: ReactNode }) {
  return (
    <main id={INHOUD_ID} tabIndex={-1} className={styles.inhoud}>
      {children}
    </main>
  );
}
