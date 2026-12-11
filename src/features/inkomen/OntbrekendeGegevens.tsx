// What is missing, as a warning (screen 4 under NIET_BEREKENBAAR, "as screen 5"): the page's
// heading line and the API's missing items (`status.ontbrekend`), each in the API's words. The
// page decides when to show it, from the API's status; nothing is derived here.
import { LuxParagraph } from '@lux-design-system/components-react';

import type { Reden } from '../../api/schemas';
import { Melding } from '../../components/Melding';
import styles from './OntbrekendeGegevens.module.scss';

type Props = { titel: string; ontbrekend: Reden[] };

export function OntbrekendeGegevens({ titel, ontbrekend }: Props) {
  return (
    <Melding type="waarschuwing">
      <LuxParagraph>
        <strong>{titel}</strong>
      </LuxParagraph>
      <ul className={styles.lijst}>
        {ontbrekend.map((reden) => (
          <li key={`${reden.code}-${reden.bronId ?? ''}`}>{reden.tekst}</li>
        ))}
      </ul>
    </Melding>
  );
}
