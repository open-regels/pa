// The H1 of every page. Sets the document title, with the ACC marker in the acceptance build
// (src/lib/siteInfo.ts), and moves focus to the H1, so a screen reader announces the new page.
// The H1 is a native element with LUX's heading class: LuxHeading does not forward the ref that
// focusing needs.
import { useEffect, useRef } from 'react';

import { getDocumentTitle } from '../lib/siteInfo';
import styles from './PageTitle.module.scss';

export function PageTitle({ titel }: { titel: string }) {
  const kop = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = getDocumentTitle(titel);
    kop.current?.focus();
  }, [titel]);

  return (
    <h1 ref={kop} tabIndex={-1} className={`utrecht-heading-1 ${styles.kop}`}>
      {titel}
    </h1>
  );
}
