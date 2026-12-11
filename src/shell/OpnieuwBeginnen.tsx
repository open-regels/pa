// "Opnieuw beginnen" in the band: starts a new sandbox session for this tab (spec D9), so the
// lijfrente added, the confirmation and the loonheffingskorting answers given here are gone, and
// goes to the start. The session id is written here, in the click handler, never while
// rendering. Ported from LVG's src/frame/OpnieuwBeginnen.tsx.
import { useNavigate } from 'react-router';

import { nieuweSessie } from '../api/client';
import styles from './TestBand.module.scss';

export function OpnieuwBeginnen() {
  const navigate = useNavigate();

  const begin = () => {
    nieuweSessie();
    void navigate('/');
  };

  return (
    <button type="button" className={styles.knop} onClick={begin}>
      Opnieuw beginnen
    </button>
  );
}
