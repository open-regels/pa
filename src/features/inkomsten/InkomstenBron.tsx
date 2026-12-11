// One income source of screen 2 as a source card: its name, the expected gross for all of 2026
// and its label (the API's `validatiestatus`), and below them what was received up to the
// peildatum, what is still expected, where the data comes from, and each item the source did not
// deliver, in the API's words. Presentation only: every amount and text is the API's, formatted
// with Intl; nothing is added up or derived. A source the citizen added has no `bron`, so it has
// no source line. The texts are the page's, as props.
import { LuxParagraph } from '@lux-design-system/components-react';

import type { Bron } from '../../api/schemas';
import { BronKaart } from '../../components/BronKaart';
import { StatusLabel } from '../../components/StatusLabel';
import { formatBedrag, formatDatum } from '../../lib/format';

export type InkomstenBronTeksten = {
  /** The label's text for the source's `validatiestatus`. */
  label: (status: Bron['validatiestatus']) => string;
  /** Received up to and including the peildatum (in words), and the amount. */
  alOntvangen: (peildatum: string, bedrag: string) => string;
  /** Still expected in the rest of 2026. */
  nogVerwacht: (bedrag: string) => string;
  /** Where the data comes from and its peildatum (in words). */
  bron: (bron: string, peildatum: string) => string;
};

type Props = { bron: Bron; tekst: InkomstenBronTeksten };

export function InkomstenBron({ bron, tekst }: Props) {
  const peildatum = formatDatum(bron.peildatum);
  return (
    <BronKaart
      titel={bron.naam}
      bedrag={bron.heelJaar}
      label={
        <StatusLabel status={bron.validatiestatus} tekst={tekst.label(bron.validatiestatus)} />
      }
    >
      <LuxParagraph>{tekst.alOntvangen(peildatum, formatBedrag(bron.alOntvangen))}</LuxParagraph>
      <LuxParagraph>{tekst.nogVerwacht(formatBedrag(bron.nogVerwacht))}</LuxParagraph>
      {bron.bron !== undefined && (
        <LuxParagraph appearance="small">{tekst.bron(bron.bron, peildatum)}</LuxParagraph>
      )}
      {bron.ontbrekend.map((reden) => (
        <LuxParagraph key={reden.code}>{reden.tekst}</LuxParagraph>
      ))}
    </BronKaart>
  );
}
