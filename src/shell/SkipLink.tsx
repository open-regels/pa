// "Naar de inhoud": the first stop in the tab order, hidden until it has focus. It moves focus to
// the content itself, so the next Tab continues there; a bare fragment link would leave focus
// on the link in some browsers and put `#inhoud` in the address.
import type { MouseEvent } from 'react';

import styles from './SkipLink.module.scss';

export function SkipLink({ doel }: { doel: string }) {
  const naarInhoud = (event: MouseEvent<HTMLAnchorElement>) => {
    const inhoud = document.getElementById(doel);
    if (!inhoud) return;
    event.preventDefault();
    inhoud.focus();
  };

  return (
    <a href={`#${doel}`} className={styles.overslaan} onClick={naarInhoud}>
      Naar de inhoud
    </a>
  );
}
