// One income source of screen 3 as a row card (wireframe 03): its name as the title, beside it
// the loonheffingskorting status label, and below it who says so, the API's sentence for an
// ONBEKEND status, and the link to screen 3b. Presentation only: the status, its origin and the
// sentence are the API's; the texts are the page's, as props.
import { LuxParagraph } from '@lux-design-system/components-react';

import type { LhkRij } from '../../api/schemas';
import { BronKaart } from '../../components/BronKaart';
import { LinkNaar } from '../../components/LinkNaar';
import { StatusLabel } from '../../components/StatusLabel';
import { formatDatum } from '../../lib/format';

export type LhkRegelTeksten = {
  /** The label's text for the row's status. */
  label: (status: LhkRij['status']) => string;
  /** A status a source delivered: the payer and the peildatum (in words), when given. */
  volgens: (uitvoerder: string, peildatum?: string) => string;
  /** A status the citizen gave. */
  doorU: string;
  /** The link's text for the row's status. */
  link: (status: LhkRij['status']) => string;
  /** The route of screen 3b for a source. */
  naar: (bronId: string) => string;
};

type Props = { rij: LhkRij; tekst: LhkRegelTeksten };

export function LhkRegel({ rij, tekst }: Props) {
  const herkomst =
    rij.herkomst === 'BURGER'
      ? tekst.doorU
      : tekst.volgens(
          rij.uitvoerder,
          rij.peildatum === undefined ? undefined : formatDatum(rij.peildatum)
        );
  return (
    <BronKaart
      titel={rij.naam}
      label={<StatusLabel status={rij.status} tekst={tekst.label(rij.status)} />}
    >
      <LuxParagraph appearance="small">{herkomst}</LuxParagraph>
      {rij.tekst !== undefined && <LuxParagraph>{rij.tekst}</LuxParagraph>}
      <LuxParagraph>
        <LinkNaar naar={tekst.naar(rij.bronId)}>{tekst.link(rij.status)}</LinkNaar>
      </LuxParagraph>
    </BronKaart>
  );
}
