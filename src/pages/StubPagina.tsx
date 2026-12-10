// A placeholder for a route that Part 6 builds: its H1 and, on a step page, its step. Each is
// replaced by the real page in its own task; this file goes when the last one is.
import { PageTitle } from '../components/PageTitle';
import { StapIndicator } from '../components/StapIndicator';
import { type StapPad, stapVan } from './stappen';

export function StubPagina({ titel, stap }: { titel: string; stap?: StapPad }) {
  return (
    <>
      {stap && <StapIndicator {...stapVan(stap)} />}
      <PageTitle titel={titel} />
    </>
  );
}
