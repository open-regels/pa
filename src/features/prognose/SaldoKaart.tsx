// The expected balance on screen 5 (wireframe 05): the page's heading for the kind of balance the
// API gives, the status label beside it, the amount large under it and the status's text. The
// amount is the API's `saldo.bedrag`, never negative (the kind says which way it goes), written
// with cents as the breakdown's balance row is. The heading, the label's text and the status text
// are the page's, as props; nothing is chosen or derived here.
import { LuxParagraph } from '@lux-design-system/components-react';

import { ContentCard } from '../../components/ContentCard';
import { type LabelStatus, StatusLabel } from '../../components/StatusLabel';
import { formatBedrag } from '../../lib/format';
import styles from './SaldoKaart.module.scss';

type Props = {
  kop: string;
  bedrag: number;
  status: LabelStatus;
  label: string;
  uitleg: string;
};

export function SaldoKaart({ kop, bedrag, status, label, uitleg }: Props) {
  return (
    <ContentCard titel={kop} bijTitel={<StatusLabel status={status} tekst={label} />}>
      <p className={styles.bedrag}>{formatBedrag(bedrag, { centen: true })}</p>
      <LuxParagraph>{uitleg}</LuxParagraph>
    </ContentCard>
  );
}
