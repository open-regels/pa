// Why the forecast is an estimate, on screen 5 under INDICATIEF: an info box with the page's
// heading line and the API's items (the reasons, then the missing items: spec, "Statuses and their
// effect"), each in the API's words. The page decides when to show it, from the API's status.
import { LuxParagraph } from '@lux-design-system/components-react';

import type { Reden } from '../../api/schemas';
import { Melding } from '../../components/Melding';
import styles from './WaaromSchatting.module.scss';

type Props = { titel: string; redenen: Reden[] };

export function WaaromSchatting({ titel, redenen }: Props) {
  return (
    <Melding type="info">
      <LuxParagraph>
        <strong>{titel}</strong>
      </LuxParagraph>
      <ul className={styles.lijst}>
        {redenen.map((reden) => (
          <li key={`${reden.code}-${reden.bronId ?? ''}`}>{reden.tekst}</li>
        ))}
      </ul>
    </Melding>
  );
}
