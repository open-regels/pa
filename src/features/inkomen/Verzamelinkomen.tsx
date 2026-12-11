// The verzamelinkomen on screen 4, the API's amount in the page's sentence, with an info button
// that explains what it is (Toelichting). Under NIET_BEREKENBAAR the API sends no verzamelinkomen,
// and nothing is shown: missing is never 0. The texts are the page's, as props.
import { LuxParagraph } from '@lux-design-system/components-react';

import { ContentCard } from '../../components/ContentCard';
import { Toelichting } from '../../components/Toelichting';
import { formatBedrag } from '../../lib/format';

export type VerzamelinkomenTeksten = {
  zin: (bedrag: string) => string;
  knop: string;
  uitleg: string;
};

type Props = { verzamelinkomen: number | undefined; tekst: VerzamelinkomenTeksten };

export function Verzamelinkomen({ verzamelinkomen, tekst }: Props) {
  if (verzamelinkomen === undefined) return null;
  return (
    <ContentCard>
      <LuxParagraph>{tekst.zin(formatBedrag(verzamelinkomen))}</LuxParagraph>
      <Toelichting knop={tekst.knop}>
        <LuxParagraph>{tekst.uitleg}</LuxParagraph>
      </Toelichting>
    </ContentCard>
  );
}
