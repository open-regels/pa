// The error state of a card: the API's title and what the citizen can do (burgerActie), and a
// retry. Without a title, only the action: the route error screen has the title as its H1.
import { LuxButton, LuxParagraph } from '@lux-design-system/components-react';

import styles from './ErrorState.module.scss';
import { Melding } from './Melding';

type Props = {
  titel?: string;
  burgerActie: string;
  opnieuwTekst?: string;
  onOpnieuw?: () => void;
};

export function ErrorState({ titel, burgerActie, opnieuwTekst, onOpnieuw }: Props) {
  return (
    <div className={styles.fout}>
      <Melding type="fout">
        {titel && (
          <LuxParagraph>
            <strong>{titel}</strong>
          </LuxParagraph>
        )}
        <LuxParagraph>{burgerActie}</LuxParagraph>
      </Melding>
      {opnieuwTekst && onOpnieuw && (
        <LuxButton type="button" appearance="secondary-action-button" onClick={onOpnieuw}>
          {opnieuwTekst}
        </LuxButton>
      )}
    </div>
  );
}
