// An info button that shows and hides a short explanation under it (screen 4: what the
// verzamelinkomen is). A disclosure: a real <button> with `aria-expanded`, pointing at the text
// with `aria-controls`; the text stays in the page, `hidden` while closed. A button rather than
// <details>/<summary>, because the spec asks for an info button and a <button> is announced as one,
// with its state, by every screen reader and browser, while <summary> is exposed differently
// across them. The info icon is decorative: the button's name is its text. No inline styles.
import { LuxButton } from '@lux-design-system/components-react';
import type { ReactNode } from 'react';
import { useId, useState } from 'react';

import { Info } from './icons';
import styles from './Toelichting.module.scss';

type Props = { knop: string; children: ReactNode };

export function Toelichting({ knop, children }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={styles.toelichting}>
      <LuxButton
        type="button"
        appearance="subtle-button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((was) => !was)}
        icon={<Info className={styles.icoon} />}
        iconPosition="start"
      >
        {knop}
      </LuxButton>
      <div id={id} hidden={!open} className={styles.tekst}>
        {children}
      </div>
    </div>
  );
}
