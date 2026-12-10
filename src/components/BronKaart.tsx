// One income source as a card (screen 2): its name as the title, beside it the expected gross
// for all of 2026 and its status label, and below the details the page passes in. An amount the
// API did not send is not shown, never as 0.
import type { ReactNode } from 'react';

import { formatBedrag } from '../lib/format';
import styles from './BronKaart.module.scss';
import { ContentCard } from './ContentCard';

type Props = {
  titel: string;
  bedrag?: number;
  label?: ReactNode;
  kopniveau?: 2 | 3;
  children: ReactNode;
};

export function BronKaart({ titel, bedrag, label, kopniveau = 2, children }: Props) {
  const bijTitel =
    bedrag === undefined && label === undefined ? undefined : (
      <div className={styles.bijTitel}>
        {bedrag !== undefined && <span className={styles.bedrag}>{formatBedrag(bedrag)}</span>}
        {label}
      </div>
    );
  return (
    <ContentCard titel={titel} kopniveau={kopniveau} bijTitel={bijTitel}>
      <div className={styles.details}>{children}</div>
    </ContentCard>
  );
}
