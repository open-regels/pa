// The development scenario: which simulated citizen the API answers for (spec, "The shell"). The
// choice is kept in sessionStorage (a scenario name only) by the API client, from the change
// handler. The current value comes in as a prop from the shell's loader, never from storage in
// render. Ported from LVG's src/frame/ScenarioSwitch.tsx.
import { useId } from 'react';
import { useNavigate } from 'react-router';

import { kiesScenario } from '../api/client';
import styles from './TestBand.module.scss';

// The names are the contract's `X-PA-Scenario` values, its default first (Shell.test.tsx checks
// them against api/openapi.yaml); the texts are the spec's.
const SCENARIOS = [
  { waarde: 'bram', tekst: 'Loonheffingskorting bij meer instanties' },
  { waarde: 'lhk-een', tekst: 'Loonheffingskorting bij één instantie' },
  { waarde: 'lhk-onbekend', tekst: 'Loonheffingskorting onbekend' },
  { waarde: 'lh-ontbreekt', tekst: 'Loonheffing ontbreekt' },
];

/**
 * Whether this build shows the switch: `VITE_SCENARIOS=aan` on acc, its previews and the dev
 * server (vite.config.js), never on the stable release, whose API ignores the scenario header.
 * Read at call time, so tests can stub it.
 */
export const scenarioKeuzeAan = (): boolean => import.meta.env.VITE_SCENARIOS === 'aan';

export function ScenarioKeuze({ scenario }: { scenario: string }) {
  const id = useId();
  const navigate = useNavigate();

  const kies = (waarde: string) => {
    kiesScenario(waarde);
    // Every page depends on the scenario; the start is where a new walk through it begins.
    void navigate('/');
  };

  return (
    <span className={styles.scenario}>
      <label htmlFor={id}>Scenario:</label>
      <select
        id={id}
        className={styles.keuze}
        value={scenario}
        onChange={(event) => kies(event.target.value)}
      >
        {SCENARIOS.map(({ waarde, tekst }) => (
          <option key={waarde} value={waarde}>
            {tekst}
          </option>
        ))}
      </select>
    </span>
  );
}
