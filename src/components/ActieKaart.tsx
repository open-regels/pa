// One action the API offers a page (contract `Actie`): its title as the card's heading, its text,
// and its link when it has one. An `href` that starts with `/` is a page of this site and
// navigates with the router; any other is an external page.
import { LuxLink, LuxParagraph } from '@lux-design-system/components-react';

import { ContentCard } from './ContentCard';
import { LinkNaar } from './LinkNaar';

type Props = { titel: string; tekst: string; linkTekst?: string; href?: string };

export function ActieKaart({ titel, tekst, linkTekst, href }: Props) {
  const link =
    href !== undefined && linkTekst !== undefined ? (
      <LuxParagraph>
        {href.startsWith('/') ? (
          <LinkNaar naar={href}>{linkTekst}</LinkNaar>
        ) : (
          <LuxLink href={href}>{linkTekst}</LuxLink>
        )}
      </LuxParagraph>
    ) : undefined;
  return (
    <ContentCard titel={titel}>
      <LuxParagraph>{tekst}</LuxParagraph>
      {link}
    </ContentCard>
  );
}
