// The expected gross income for all of 2026 on screen 4, large, and under it what was received
// up to the peildatum and what is still expected, each as a meter with its amount in text
// (wireframe 04). Every amount, and each meter's `value` and `max`, is the API's: the total is
// `totaalBruto`, nothing is added up or derived here. Under NIET_BEREKENBAAR the API sends no
// totals, so the card is not shown; a meter whose amount is missing is left out, never shown as
// 0. The texts are the page's, as props.
import { LuxParagraph } from '@lux-design-system/components-react';

import type { Inkomen } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { Voortgang } from '../../components/Voortgang';
import { formatBedrag, formatDatum } from '../../lib/format';
import styles from './VerwachtInkomen.module.scss';

export type VerwachtInkomenTeksten = {
  totaal: string;
  /** Received up to and including the peildatum (in words). */
  alOntvangen: (peildatum: string) => string;
  nogVerwacht: string;
};

type Props = { inkomen: Inkomen; tekst: VerwachtInkomenTeksten };

export function VerwachtInkomen({ inkomen, tekst }: Props) {
  const { totaalBruto, alOntvangen, nogVerwacht, peildatum } = inkomen;
  if (totaalBruto === undefined) return null;
  return (
    <ContentCard>
      <div>
        <LuxParagraph className={styles.label}>{tekst.totaal}</LuxParagraph>
        <p className={styles.bedrag}>{formatBedrag(totaalBruto)}</p>
      </div>
      {alOntvangen !== undefined && (
        <Voortgang
          label={tekst.alOntvangen(formatDatum(peildatum))}
          waarde={alOntvangen}
          max={totaalBruto}
        />
      )}
      {nogVerwacht !== undefined && (
        <Voortgang label={tekst.nogVerwacht} waarde={nogVerwacht} max={totaalBruto} />
      )}
    </ContentCard>
  );
}
