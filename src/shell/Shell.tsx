// The Persoonlijke Assistent shell, after the wireframes (spec D2, "The shell"): the skip link,
// the test band, the header, the content in `main`, and the footer. Replaces LVG's stand-in
// MijnOverheid frame. Pages, features and components never import from here.
import type { ReactNode } from 'react';

import { Footer } from './Footer';
import { Header } from './Header';
import { Hoofdinhoud, INHOUD_ID } from './Hoofdinhoud';
import { scenarioKeuzeAan } from './ScenarioKeuze';
import styles from './Shell.module.scss';
import { SkipLink } from './SkipLink';
import { TestBand } from './TestBand';

type Props = {
  /** The chosen scenario, from the shell's loader. */
  scenario: string;
  /** Whether the band shows the scenario switch; by default the build decides. */
  scenarioKeuze?: boolean;
  children: ReactNode;
};

export function Shell({ scenario, scenarioKeuze = scenarioKeuzeAan(), children }: Props) {
  return (
    <div className={styles.shell}>
      <SkipLink doel={INHOUD_ID} />
      <TestBand scenario={scenario} scenarioKeuze={scenarioKeuze} />
      <Header />
      <Hoofdinhoud>{children}</Hoofdinhoud>
      <Footer />
    </div>
  );
}
