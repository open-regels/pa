// The ALTCHA check of the feedback form (acc only), as in RBA, but in the build for a strict
// CSP: `altcha/external` injects no styles and starts no worker from a blob. Its stylesheet
// is an ordinary CSS file, and the SHA worker is a file Vite emits next to the bundle, so both
// load from 'self'. Only the feedback modal imports this file, through the dynamic import of
// FeedbackKnop (feedbackSchakelaar.ts), so a build without the flag carries none of it.
import 'altcha/external';
import 'altcha/i18n/nl';
import 'altcha/altcha.css';
import type {} from 'altcha/types/react';
import ShaWorker from 'altcha/workers/sha?worker';
import { useEffect, useRef } from 'react';

import { altchaFetch } from '../../api/altcha';
import styles from './AltchaWidget.module.scss';

// The API signs v1 challenges with SHA-256 (altcha-lib/v1); this is the only algorithm needed.
globalThis.$altcha.algorithms.set('SHA-256', () => new ShaWorker());

// Defaults for every widget (this is the only one). The challenge request goes through
// src/api/, which asks for Dutch and checks the answer. The widget would show its technical
// error ("Server responded with 503"); formatError gives ALTCHA's own Dutch text for a failed
// check instead.
globalThis.$altcha.defaults.set({
  fetch: altchaFetch,
  formatError: () => 'Verificatie mislukt. Probeer het later opnieuw.',
});

// As in RBA: no ALTCHA footer and logo.
const CONFIGURATIE = JSON.stringify({ hideFooter: true, hideLogo: true });

type Props = {
  uitdagingUrl: string;
  onOpgelost: (payload: string) => void;
  onVerlopen: () => void;
};

type Statuswijziging = CustomEvent<{ payload: string | null; state: string }>;

export function AltchaWidget({ uitdagingUrl, onOpgelost, onVerlopen }: Props) {
  const ref = useRef<HTMLElement>(null);
  // The latest callbacks, so the listener is added once and never misses a change.
  const callbacks = useRef({ onOpgelost, onVerlopen });
  useEffect(() => {
    callbacks.current = { onOpgelost, onVerlopen };
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const bijWijziging = (event: Event) => {
      const { payload, state } = (event as Statuswijziging).detail;
      if (state === 'verified' && payload) callbacks.current.onOpgelost(payload);
      else if (state === 'expired' || state === 'error') callbacks.current.onVerlopen();
    };
    element.addEventListener('statechange', bijWijziging);
    return () => element.removeEventListener('statechange', bijWijziging);
  }, []);

  return (
    <div className={styles.altcha}>
      <altcha-widget
        ref={ref}
        challenge={uitdagingUrl}
        language="nl"
        configuration={CONFIGURATIE}
      />
    </div>
  );
}
