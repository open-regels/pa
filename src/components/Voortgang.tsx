// A progress bar for an amount (screen 4: received and still expected): a native <meter> with
// `value` and `max` as the API gives them, labelled, and the amount always as text beside it,
// so nothing depends on the bar alone.
import { useId } from 'react';

import { formatBedrag } from '../lib/format';
import styles from './Voortgang.module.scss';

type Props = { label: string; waarde: number; max: number };

export function Voortgang({ label, waarde, max }: Props) {
  const id = useId();
  return (
    <div className={styles.voortgang}>
      <div className={styles.kopregel}>
        <label htmlFor={id}>{label}</label>
        <span className={styles.bedrag}>{formatBedrag(waarde)}</span>
      </div>
      <meter id={id} className={styles.meter} min={0} max={max} value={waarde} />
    </div>
  );
}
