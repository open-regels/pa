// One action the API offers a page (contract `Actie`): its title as the card's heading, its text,
// and its link when it has one. An `href` that starts with `/` is a page of this site and
// navigates with the router; any other is an external page (src/api/schemas.ts keeps only an
// absolute https address), marked as external (ExterneLink). `kopniveau` 3 puts the cards under
// a heading of the page (screen 5's `Wat kunt u doen?`).
import { LuxParagraph } from '@lux-design-system/components-react';

import { ContentCard } from './ContentCard';
import { ExterneLink } from './ExterneLink';
import { LinkNaar } from './LinkNaar';

type Props = {
  titel: string;
  tekst: string;
  linkTekst?: string;
  href?: string;
  kopniveau?: 2 | 3;
};

export function ActieKaart({ titel, tekst, linkTekst, href, kopniveau }: Props) {
  const link =
    href !== undefined && linkTekst !== undefined ? (
      <LuxParagraph>
        {href.startsWith('/') ? (
          <LinkNaar naar={href}>{linkTekst}</LinkNaar>
        ) : (
          <ExterneLink href={href}>{linkTekst}</ExterneLink>
        )}
      </LuxParagraph>
    ) : undefined;
  return (
    <ContentCard titel={titel} kopniveau={kopniveau}>
      <LuxParagraph>{tekst}</LuxParagraph>
      {link}
    </ContentCard>
  );
}
