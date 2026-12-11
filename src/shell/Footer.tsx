// The footer (spec, "The shell"): `Persoonlijke Assistent · proefversie`, and `Over deze
// proefversie` to the account page, which explains the sandbox.
import { LinkNaar } from '../components/LinkNaar';
import styles from './Footer.module.scss';

export function Footer() {
  return (
    <footer className={styles.voet}>
      <p className={styles.inhoud}>
        Persoonlijke Assistent · proefversie ·{' '}
        <LinkNaar naar="/account" className={styles.link}>
          Over deze proefversie
        </LinkNaar>
      </p>
    </footer>
  );
}
