// Whether this build has the feedback form. Only the acceptance build is made with
// VITE_FEEDBACK=aan; the stable release has neither the form nor its code path.
// Read at call time, so tests can stub it.
export const feedbackAan = (): boolean => import.meta.env.VITE_FEEDBACK === 'aan';
