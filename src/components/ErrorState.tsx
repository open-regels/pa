// The error state of a card: the API's title and what the citizen can do (burgerActie), and a
// retry. Without a title, only the action: the route error screen has the title as its H1. Inside
// a live region that stays (`binnenLiveRegio`) the alert is no live region of its own, so it is
// announced once.
import { LuxButton, LuxParagraph } from '@lux-design-system/components-react';

import styles from './ErrorState.module.scss';
import { Melding } from './Melding';

type Props = {
  titel?: string;
  burgerActie: string;
  opnieuwTekst?: string;
  onOpnieuw?: () => void;
  binnenLiveRegio?: boolean;
};

export function ErrorState({
  titel,
  burgerActie,
  opnieuwTekst,
  onOpnieuw,
  binnenLiveRegio = false,
}: Props) {
  return (
    <div className={styles.fout}>
      <Melding type="fout" binnenLiveRegio={binnenLiveRegio}>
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
