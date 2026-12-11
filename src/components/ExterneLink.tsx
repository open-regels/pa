// A LUX link to another website, marked as external (Task 30 review M4, done in Task 32): an icon
// after the text, joined to its last word, and for screen readers ` (externe website)` in its
// name, so the icon carries no meaning of its own. It opens in the same tab, as every link of this
// site, so it needs no `rel`. The address comes from the API, checked in src/api/schemas.ts.
import { LuxLink } from '@lux-design-system/components-react';
import type { ReactNode } from 'react';

import styles from './ExterneLink.module.scss';
import { ExterneWebsite } from './icons';

/** The marker for screen readers; in the owner's B1 review. */
const EXTERN = '(externe website)';

/**
 * Joins the icon to the link's last word, so at 375 px the icon never wraps onto a line of its
 * own (Task 32 review M3); with `bijIcoon`'s `white-space: nowrap` no line breaks before it.
 */
const NBSP = '\u00a0';

type Props = { href: string; children: ReactNode };

export function ExterneLink({ href, children }: Props) {
  return (
    <LuxLink href={href}>
      {children}
      {NBSP}
      <span className={styles.bijIcoon}>
        <ExterneWebsite className={styles.icoon} />
        <span className={styles.verborgen}>{EXTERN}</span>
      </span>
    </LuxLink>
  );
}
