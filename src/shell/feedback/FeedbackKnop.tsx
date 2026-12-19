// The `Feedback` button in the test band and its modal (acc only). Loaded only through
// src/shell/feedbackSchakelaar.ts, so a build without VITE_FEEDBACK=aan carries none of it.
// A native <dialog> opened with showModal() gives the focus trap, Esc and the backdrop. The
// form is mounted only while the modal is open: closing it, also during a send, throws away
// what was typed and any late answer, so the next opening starts empty. Ported from LVG's
// src/frame/feedback/FeedbackKnop.tsx; the scenario is read when the form is sent.
import { useEffect, useId, useRef, useState } from 'react';

import styles from '../TestBand.module.scss';
import feedbackStyles from './Feedback.module.scss';
import { FeedbackFormulier } from './FeedbackFormulier';

export default function FeedbackKnop() {
  const [open, setOpen] = useState(false);
  const knop = useRef<HTMLButtonElement>(null);
  const dialoog = useRef<HTMLDialogElement>(null);
  const kop = useRef<HTMLHeadingElement>(null);
  const kopId = useId();

  useEffect(() => {
    const modal = dialoog.current;
    if (!open || !modal) return;
    if (!modal.open) modal.showModal();
    kop.current?.focus();
  }, [open]);

  const sluit = () => dialoog.current?.close();

  // Fires for Annuleren, Sluiten and Esc alike.
  const bijSluiten = () => {
    setOpen(false);
    knop.current?.focus();
  };

  return (
    <>
      <button ref={knop} type="button" className={styles.knop} onClick={() => setOpen(true)}>
        Feedback
      </button>
      <dialog
        ref={dialoog}
        aria-labelledby={kopId}
        className={feedbackStyles.dialoog}
        onClose={bijSluiten}
      >
        {open && (
          <FeedbackFormulier
            onSluiten={sluit}
            kop={
              <h2 ref={kop} id={kopId} tabIndex={-1} className={feedbackStyles.kop}>
                Feedback geven
              </h2>
            }
          />
        )}
      </dialog>
    </>
  );
}
