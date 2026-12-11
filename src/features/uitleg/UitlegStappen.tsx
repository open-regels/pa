// The numbered steps of screen 6 (wireframe 06): an ordered list of cards, in the API's order,
// each with the page's title and the API's text (with the decision's amounts, or under
// NIET_BEREKENBAAR in general words). The number is the step's place in the list; it is in the
// heading too, as the wireframe writes it, so it shows on every card. A step without a title
// (a code the page has none for) still shows its text: nothing the API sends is dropped.
import { LuxParagraph } from '@lux-design-system/components-react';

import { ContentCard } from '../../components/ContentCard';
import styles from './UitlegStappen.module.scss';

export type UitlegStap = { sleutel: string; titel?: string; tekst: string };

export function UitlegStappen({ stappen }: { stappen: UitlegStap[] }) {
  return (
    <ol className={styles.stappen}>
      {stappen.map((stap, index) => (
        <li key={stap.sleutel}>
          <ContentCard titel={stap.titel && `${index + 1}. ${stap.titel}`}>
            <LuxParagraph>{stap.tekst}</LuxParagraph>
          </ContentCard>
        </li>
      ))}
    </ol>
  );
}
