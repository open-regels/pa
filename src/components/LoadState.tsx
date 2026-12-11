// The loading state of a card: says so in text, and marks itself busy. Inside a live region that
// stays while its content changes (`binnenLiveRegio`), it is plain text: the region announces it,
// and a status region of its own would announce it twice.
import styles from './LoadState.module.scss';

type Props = { tekst: string; binnenLiveRegio?: boolean };

export function LoadState({ tekst, binnenLiveRegio = false }: Props) {
  if (binnenLiveRegio) return <div className={styles.laden}>{tekst}</div>;
  return (
    <div role="status" aria-busy="true" className={styles.laden}>
      {tekst}
    </div>
  );
}
