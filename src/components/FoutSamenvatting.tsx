// The error summary above a form after a refused submit (spec, "Accessibility and language": form
// errors linked to their fields and summarised). It shows the API's title and burgerActie and
// each of the API's messages as a link to its field, and takes focus when it appears or a new
// submit is refused again, so a screen reader reads it at once (WCAG 3.3.1, 2.4.3). A link moves
// focus to its field; a message without a field on the form is listed without a link.
//
// A refusal is known by the identity of `fouten`: the page passes one list per refused submit
// (memoised on the action's result) and the summary takes focus when it mounts and whenever that
// list is a new one, never on a render in between, so focus stays where the citizen put it.
import { LuxParagraph } from '@lux-design-system/components-react';
import { type MouseEvent, useEffect, useRef } from 'react';

import styles from './FoutSamenvatting.module.scss';
import { Melding } from './Melding';

export type SamengevatteFout = {
  melding: string;
  /** The id of the field it belongs to, when the form has it. */
  veldId?: string;
};

type Props = {
  titel: string;
  burgerActie: string;
  /** The API's messages: a new list for each refused submit, the same list between them. */
  fouten: SamengevatteFout[];
};

function naarVeld(event: MouseEvent<HTMLAnchorElement>, veldId: string) {
  const veld = document.getElementById(veldId);
  if (!veld) return;
  // Focus, not only scroll: the browser's own jump to `#id` leaves focus where it was.
  event.preventDefault();
  veld.focus();
}

export function FoutSamenvatting({ titel, burgerActie, fouten }: Props) {
  const kader = useRef<HTMLDivElement>(null);

  useEffect(() => {
    kader.current?.focus();
  }, [fouten]);

  return (
    <div ref={kader} tabIndex={-1} className={styles.kader}>
      <Melding type="fout">
        <LuxParagraph>
          <strong>{titel}</strong>
        </LuxParagraph>
        <LuxParagraph>{burgerActie}</LuxParagraph>
        {fouten.length > 0 && (
          <ul className={styles.lijst}>
            {fouten.map(({ melding, veldId }) => (
              <li key={`${veldId ?? ''}-${melding}`}>
                {veldId === undefined ? (
                  melding
                ) : (
                  <a
                    href={`#${veldId}`}
                    className="utrecht-link lux-link"
                    onClick={(event) => naarVeld(event, veldId)}
                  >
                    {melding}
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </Melding>
    </div>
  );
}
