// What the citizen can do, on screen 5 under NIET_BEREKENBAAR: the page's heading and every action
// the API sends (`acties`), in the API's order, each as an action card with its title, its text
// and its link when it has one, as screens 1b and 2 show actions (owner's decision of 11 December
// 2026, Task 29). The cards' titles sit one level under the heading. The page chooses no action:
// it shows what the API offers.
import { useId } from 'react';

import type { Actie } from '../../api/schemas';
import { ActieKaart } from '../../components/ActieKaart';
import styles from './WatKuntUDoen.module.scss';

type Props = { titel: string; acties: Actie[] };

export function WatKuntUDoen({ titel, acties }: Props) {
  const kopId = useId();
  return (
    <section aria-labelledby={kopId} className={styles.acties}>
      <h2 id={kopId} className={`utrecht-heading-2 ${styles.kop}`}>
        {titel}
      </h2>
      {acties.map((actie) => (
        <ActieKaart
          key={actie.type}
          titel={actie.titel}
          tekst={actie.tekst}
          linkTekst={actie.linkTekst}
          href={actie.href}
          kopniveau={3}
        />
      ))}
    </section>
  );
}
