// The step indicator above the H1 of the step pages 1b to 8 (spec, "Information architecture"):
// `Stap [n] van [totaal]: [naam]` and, when there is one, a `Vorige stap` link. The wording is
// the spec's own for this component; the number, total, name and previous route are props.
// Pages do not render it themselves: PageTitle does, with `stap`, and points the H1's
// `aria-describedby` at the step text through `tekstId` (owner's decision of 11 December 2026).
//
// `Volgende stap` sits opposite `Vorige stap`, on the same row, only when the page gives a next
// target: where the page's own forward button is plain navigation, to the same address (owner's
// decision of 11 December 2026, next-step link). Where that depends on the page's data, the
// target is a promise of it, and the link appears once it arrives; a target of none, or a failed
// one, shows no link. The chevrons are decorative: each link's name is its text.
//
// Each new promise (the page's data loaded again) gets a new Suspense boundary, keyed by the
// promise, as in src/pages/KaartMetGegevens.tsx: in React Router's transition an old boundary
// that suspends again would hold the whole page, the cards' `Gegevens laden…` included, until the
// new data arrived. With the key the link goes while the data loads, as the forward button does.
import { Suspense } from 'react';
import { Await } from 'react-router';

import { ChevronLinks, ChevronRechts } from './icons';
import { LinkNaar } from './LinkNaar';
import styles from './StapIndicator.module.scss';

// An id per promise, for the boundary's key.
const ids = new WeakMap<Promise<unknown>, number>();
let laatste = 0;
function sleutelVan(belofte: Promise<unknown>): number {
  let id = ids.get(belofte);
  if (id === undefined) {
    laatste += 1;
    id = laatste;
    ids.set(belofte, id);
  }
  return id;
}

/** Where `Volgende stap` leads: none, a route, or a route (or none) still on its way. */
export type VolgendeStap = string | undefined | Promise<string | undefined>;

export type Stap = {
  nummer: number;
  totaal: number;
  naam: string;
  vorige?: string;
  volgende?: VolgendeStap;
};

type Props = Stap & {
  /** The id of the step text, for the H1's accessible description. */
  tekstId?: string;
};

function VolgendeLink({ naar }: { naar: string | undefined }) {
  if (naar === undefined) return null;
  return (
    <LinkNaar naar={naar} icon={<ChevronRechts />} iconPosition="end" className={styles.volgende}>
      Volgende stap
    </LinkNaar>
  );
}

export function StapIndicator({ nummer, totaal, naam, vorige, volgende, tekstId }: Props) {
  return (
    <div className={styles.stap}>
      <p id={tekstId} className={styles.tekst}>
        Stap {nummer} van {totaal}: {naam}
      </p>
      {(vorige !== undefined || volgende !== undefined) && (
        <div className={styles.navigatie}>
          {vorige !== undefined && (
            <LinkNaar naar={vorige} icon={<ChevronLinks />} iconPosition="start">
              Vorige stap
            </LinkNaar>
          )}
          {volgende instanceof Promise ? (
            <Suspense key={sleutelVan(volgende)} fallback={null}>
              <Await resolve={volgende} errorElement={null}>
                {(naar: string | undefined) => <VolgendeLink naar={naar} />}
              </Await>
            </Suspense>
          ) : (
            <VolgendeLink naar={volgende} />
          )}
        </div>
      )}
    </div>
  );
}
