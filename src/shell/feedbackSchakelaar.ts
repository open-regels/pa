// The feedback button in the band, only in a build made with VITE_FEEDBACK=aan (acc). The
// literal comparison at module level is folded by Rollup at build time: without the flag the
// dynamic import is gone, so the stable build has no feedback chunk, no ALTCHA and no
// `/feedback` path (scripts/check-bundle.mjs checks this). Hence not feedbackAan(), which is
// read at call time and would keep the import in every build.
import { lazy } from 'react';

export const FeedbackKnop =
  import.meta.env.VITE_FEEDBACK === 'aan' ? lazy(() => import('./feedback/FeedbackKnop')) : null;
