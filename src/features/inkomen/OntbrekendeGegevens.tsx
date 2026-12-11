// What is missing, as a warning (screen 4 under NIET_BEREKENBAAR, "as screen 5"): the page's
// heading and the API's missing items (`status.ontbrekend`), each in the API's words. The heading
// is an H2, as its sibling `Wat kunt u doen?`, so heading navigation reaches the missing items
// (owner's decision of 11 December 2026, Task 34); it keeps the look of the alert's bold first
// line. The page decides when to show it, from the API's status; nothing is derived here.
import type { Reden } from '../../api/schemas';
import { Melding } from '../../components/Melding';
import styles from './OntbrekendeGegevens.module.scss';

type Props = { titel: string; ontbrekend: Reden[] };

export function OntbrekendeGegevens({ titel, ontbrekend }: Props) {
  return (
    <Melding type="waarschuwing">
      <h2 className={styles.kop}>{titel}</h2>
      <ul className={styles.lijst}>
        {ontbrekend.map((reden) => (
          <li key={`${reden.code}-${reden.bronId ?? ''}`}>{reden.tekst}</li>
        ))}
      </ul>
    </Melding>
  );
}
