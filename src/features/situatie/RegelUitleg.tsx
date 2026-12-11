// Screen 1b's card `Wat betekent dit voor de berekening?`: the API's texts of rules F01 and F02,
// one paragraph each, in the API's order, or its single text when the rule engine was not
// available. When the API says the citizen is out of scope (`buitenScope`, F01's outcome), F01's
// text is its reason and shows as a warning. The page decides nothing: the texts and the
// outcome are the API's.
import { LuxParagraph } from '@lux-design-system/components-react';

import type { Uitleg } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { Melding } from '../../components/Melding';

/** The code of the scope rule, whose text is the reason when the citizen is out of scope. */
const SCOPE_REGEL = 'F01';

type Props = { titel: string; uitleg: Uitleg[]; buitenScope: boolean };

export function RegelUitleg({ titel, uitleg, buitenScope }: Props) {
  return (
    <ContentCard titel={titel}>
      {uitleg.map(({ code, tekst }) =>
        buitenScope && code === SCOPE_REGEL ? (
          <Melding key={code} type="waarschuwing">
            <LuxParagraph>{tekst}</LuxParagraph>
          </Melding>
        ) : (
          <LuxParagraph key={code}>{tekst}</LuxParagraph>
        )
      )}
    </ContentCard>
  );
}
