// The H1 of every page. Sets the document title, with the ACC marker in the acceptance build
// (src/lib/siteInfo.ts), and moves focus to the H1 after navigation, so a screen reader announces
// the new page (spec, "Accessibility"). The H1 is a native element with LUX's heading class:
// LuxHeading does not forward the ref that focusing needs.
//
// Focus moves once per page: when the page's path or its title changes, not when a card's data
// arrives (the cards load inside their own Suspense boundaries, below the H1). On the first load
// of the document focus stays at the top, so the skip link is the first Tab stop: React Router
// gives the document's first history entry the key `default`, and only that one. (Going back to
// that entry later shows the same key, and focus then stays where the browser puts it.)
//
// On a step page (`stap`) the step indicator renders above the H1, as in the wireframes, and the
// H1 is described by the step text (`aria-describedby`), so a screen reader announces the step
// when focus arrives on the H1 (owner's decision of 11 December 2026, Task 25). A page without a
// step gets a plain H1.
import { useEffect, useId, useRef } from 'react';
import { useLocation } from 'react-router';

import { getDocumentTitle } from '../lib/siteInfo';
import styles from './PageTitle.module.scss';
import { type Stap, StapIndicator } from './StapIndicator';

/** React Router's key for the document's first history entry. */
const EERSTE_LADING = 'default';

export function PageTitle({ titel, stap }: { titel: string; stap?: Stap }) {
  const kop = useRef<HTMLHeadingElement>(null);
  const stapId = useId();
  const { pathname, key } = useLocation();
  // Not the key itself: a change of the search alone (a GET form on the page) is no new page.
  const eersteLading = key === EERSTE_LADING;

  useEffect(() => {
    document.title = getDocumentTitle(titel);
    if (!eersteLading) kop.current?.focus();
  }, [titel, pathname, eersteLading]);

  return (
    <>
      {stap && <StapIndicator {...stap} tekstId={stapId} />}
      <h1
        ref={kop}
        tabIndex={-1}
        aria-describedby={stap ? stapId : undefined}
        className={`utrecht-heading-1 ${styles.kop}`}
      >
        {titel}
      </h1>
    </>
  );
}
