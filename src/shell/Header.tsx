// The header, after the wireframes: `Persoonlijke Assistent` to the start, `Mijn account` to the
// account page (spec, "The shell").
import { LinkNaar } from '../components/LinkNaar';
import styles from './Header.module.scss';

export function Header() {
  return (
    <header className={styles.kop}>
      <div className={styles.inhoud}>
        <LinkNaar naar="/" className={`${styles.link} ${styles.merk}`}>
          Persoonlijke Assistent
        </LinkNaar>
        <LinkNaar naar="/account" className={styles.link}>
          Mijn account
        </LinkNaar>
      </div>
    </header>
  );
}
