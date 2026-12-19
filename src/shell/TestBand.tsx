// The test band, on every site (spec, "The shell"): it says this is a sandbox with example data
// and which build is running; `Opnieuw beginnen` starts over; the scenario switch shows only in
// builds that allow it; `Feedback` only in the acceptance build (feedbackSchakelaar.ts). After
// LVG's stand-in band.
import { Suspense } from 'react';

import { getBuildInfo } from '../lib/buildInfo';
import { FeedbackKnop } from './feedbackSchakelaar';
import { OpnieuwBeginnen } from './OpnieuwBeginnen';
import { ScenarioKeuze } from './ScenarioKeuze';
import styles from './TestBand.module.scss';

type Props = { scenario: string; scenarioKeuze: boolean };

export function TestBand({ scenario, scenarioKeuze }: Props) {
  const build = getBuildInfo();
  return (
    <aside aria-label="Proefomgeving" className={styles.band}>
      {/* One row, in reading order: left the text and the switch, right the buttons and the build
          line. It wraps on narrow screens. */}
      <div className={styles.regel}>
        <div className={styles.groep}>
          <p className={styles.tekst}>Proefomgeving · voorbeeldgegevens</p>
          {scenarioKeuze && <ScenarioKeuze scenario={scenario} />}
        </div>
        <div className={`${styles.groep} ${styles.rechts}`}>
          <OpnieuwBeginnen />
          {FeedbackKnop && (
            <Suspense fallback={null}>
              <FeedbackKnop />
            </Suspense>
          )}
          {/* The full SHA is in the title, so it can be copied without cluttering the line. */}
          <p className={styles.build} title={build.sha || undefined}>
            {build.label}
          </p>
        </div>
      </div>
    </aside>
  );
}
