// The target of `Volgende stap` in the step indicator (owner's decision of 11 December 2026,
// next-step link): where the page's own forward button leads, and only while that button is plain
// navigation. A page that shows its forward button from its data passes the same function to this
// hook as it uses for the button, so the link and the button cannot drift apart. It decides
// nothing new: `naar` is the page's existing condition and address.
//
// The data is often a promise from the loader (KaartMetGegevens): the target is then a promise
// too, that never fails. A failed call shows the error card and no forward button, so it gives
// no target. One target per data value, so the indicator does not wait again on every render.
import { useMemo } from 'react';

import type { VolgendeStap } from '../components/StapIndicator';

/** `naar` must be stable (defined outside the component). */
export function useVolgendeStap<T>(
  gegevens: Promise<T> | T,
  naar: (data: T) => string | undefined
): VolgendeStap {
  return useMemo(
    () => (gegevens instanceof Promise ? gegevens.then(naar, () => undefined) : naar(gegevens)),
    // `naar` is a module-level function of the page, so only new data gives a new target.
    [gegevens, naar]
  );
}
