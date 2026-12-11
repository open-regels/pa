// An alert box with LUX's look: the same Utrecht/LUX alert classes as LuxAlert, our own icon.
// LuxAlert itself cannot be used: its icon (LuxIcon) renders a <style> element, which the
// strict CSP blocks. The spec's three kinds: `info`, `waarschuwing` (the wireframes'
// sand-coloured "Aandachtspunt", with a warning icon) and `fout`. Only an error is announced,
// unless it sits in a live region that announces it already (`binnenLiveRegio`).
import type { ReactNode } from 'react';

import { Info, Waarschuwing } from './icons';
import styles from './Melding.module.scss';

export type MeldingType = 'info' | 'waarschuwing' | 'fout';

const KLASSE = { info: 'info', waarschuwing: 'warning', fout: 'error' } as const;

type Props = { type: MeldingType; binnenLiveRegio?: boolean; children: ReactNode };

export function Melding({ type, binnenLiveRegio = false, children }: Props) {
  const Icoon = type === 'info' ? Info : Waarschuwing;
  return (
    <div className={`utrecht-alert utrecht-alert--${KLASSE[type]} lux-alert`}>
      <div className="utrecht-alert__icon">
        <span className="utrecht-icon" aria-hidden="true">
          <Icoon className={styles.icoon} />
        </span>
      </div>
      <div className="utrecht-alert__content">
        <div
          className="utrecht-alert__message"
          role={type === 'fout' && !binnenLiveRegio ? 'alert' : undefined}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
