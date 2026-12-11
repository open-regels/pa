// One scenario on screen 7 (wireframe 07): its title, its label beside it (`REFERENTIE` or
// `SIMULATIE`, the API's kind of scenario), its description, and then what the page puts in it
// (amounts, B's form). The title, the label's text and the description are the page's, as props;
// nothing is chosen or derived here.
import { LuxParagraph } from '@lux-design-system/components-react';
import type { ReactNode } from 'react';

import type { Scenario } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { StatusLabel } from '../../components/StatusLabel';

type Props = {
  titel: string;
  soort: Scenario['soort'];
  label: string;
  /** Left out when there is none, such as A's text without the F11 signal. */
  omschrijving?: string;
  children?: ReactNode;
};

export function ScenarioKaart({ titel, soort, label, omschrijving, children }: Props) {
  return (
    <ContentCard titel={titel} bijTitel={<StatusLabel status={soort} tekst={label} />}>
      {omschrijving && <LuxParagraph>{omschrijving}</LuxParagraph>}
      {children}
    </ContentCard>
  );
}
