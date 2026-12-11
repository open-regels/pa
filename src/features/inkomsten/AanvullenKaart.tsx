// Screen 2's card that asks for a source the API cannot fetch (spec 2: label `AANVULLEN`, button
// `Inkomsten toevoegen`). The API offers it as the action `inkomsten-toevoegen`; its title, text,
// button text and route are the API's, the label's text is the page's.
import { LuxParagraph } from '@lux-design-system/components-react';

import type { Actie } from '../../api/schemas';
import { BronKaart } from '../../components/BronKaart';
import { KnopLink } from '../../components/KnopLink';
import { StatusLabel } from '../../components/StatusLabel';

type Props = { actie: Actie; label: string };

export function AanvullenKaart({ actie, label }: Props) {
  return (
    <BronKaart titel={actie.titel} label={<StatusLabel status="AANVULLEN" tekst={label} />}>
      <LuxParagraph>{actie.tekst}</LuxParagraph>
      {actie.href !== undefined && actie.linkTekst !== undefined && (
        <div>
          <KnopLink naar={actie.href} soort="secundair">
            {actie.linkTekst}
          </KnopLink>
        </div>
      )}
    </BronKaart>
  );
}
