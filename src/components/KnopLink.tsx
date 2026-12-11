// A link to a route that looks like a LUX button: for a step that navigates and submits nothing
// (spec, "Shared patterns"). An <a> with LUX's button classes, so it is a link for a screen
// reader and for the browser (open in a new tab), and router navigation without a page load.
import type { ReactNode } from 'react';
import { useHref, useLinkClickHandler } from 'react-router';

import styles from './KnopLink.module.scss';

type Props = { naar: string; soort?: 'primair' | 'secundair'; children: ReactNode };

const ACTIE = { primair: 'primary-action', secundair: 'secondary-action' } as const;

export function KnopLink({ naar, soort = 'primair', children }: Props) {
  const href = useHref(naar);
  const onClick = useLinkClickHandler<HTMLAnchorElement>(naar);
  return (
    <a
      href={href}
      onClick={onClick}
      className={`utrecht-button utrecht-button--${ACTIE[soort]} lux-button ${styles.knop}`}
    >
      {children}
    </a>
  );
}
