// Whether this build has the feedback form. Only the acceptance build is made with
// VITE_FEEDBACK=aan; the stable release has neither the form nor its code path.
// Read at call time, so tests can stub it: it mirrors scenarioKeuzeAan() (src/shell/
// ScenarioKeuze.tsx) for checks made when code runs. src/shell/feedbackSchakelaar.ts
// deliberately does not call it but compares the literal at module level, so Rollup folds the
// comparison and drops the feedback import from the stable build.
export const feedbackAan = (): boolean => import.meta.env.VITE_FEEDBACK === 'aan';
