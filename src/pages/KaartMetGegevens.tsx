// The loading pattern of every screen (spec, "Shared states"; owner's decision of 10 December
// 2026, before Part 6). A loader returns its API calls as un-awaited promises; the page renders its
// step and its H1 at once, and each card through this component:
// - while the data is on its way, the card shows `Gegevens laden…` (LoadState: role status,
//   aria-busy);
// - when it fails, the card shows the API's title and burgerActie (or the general texts for an
//   error that is not the API's) and `Probeer opnieuw`, which runs the page's loaders again; the
//   page's H1, step and other cards stay;
// - when it arrives, `children` renders the card(s) from it.
// The H1 sits outside the Suspense boundary, so data arriving never mounts it again and focus
// stays where PageTitle put it. A loader that throws (an awaited call that fails) still shows
// RouteFout instead of the page.
//
// Every new promise (after `Probeer opnieuw`, a search change such as `?instantie=`, or loading
// the same page again) gets a new Suspense boundary, keyed by the promise. React Router updates
// in a transition, and in a transition React keeps a boundary's old content until the new data
// arrives: without the key the old card, with the old amounts or the old error, would stay on
// screen with no sign of loading.
//
// After `Probeer opnieuw` the button that had focus is gone. Focus stays where the citizen was
// (WCAG 2.4.3): on the loading card's heading while the data is on its way (a screen reader names
// the card that is loading), on the error card's heading when the call fails again, and on the
// start of the restored content once it arrives, so the next thing read is the content's first
// line, not a heading further down (coordinator's ruling of 11 December 2026, Task 25 review I1).
//
// It lives in src/pages/ because it maps an ApiError to its texts (src/api/) and carries the
// shared-state copy once, so no screen repeats it.
import type { MutableRefObject, ReactNode, RefObject } from 'react';
import { Suspense, useEffect, useRef } from 'react';
import { Await, useAsyncError, useRevalidator } from 'react-router';

import { voorDeBurger } from '../api/client';
import { ContentCard } from '../components/ContentCard';
import { ErrorState } from '../components/ErrorState';
import { LoadState } from '../components/LoadState';
import styles from './KaartMetGegevens.module.scss';

/** The spec's loading text ("Shared states"), the one copy of it. */
export const GEGEVENS_LADEN = 'Gegevens laden…';
const OPNIEUW = 'Probeer opnieuw';

/**
 * An API call for a loader to return un-awaited. A call can fail before the card's `Await` is
 * rendered and handles it; the empty handler keeps that from being reported as an unhandled
 * rejection. The card still gets the failure: the promise itself is returned unchanged.
 */
export function uitgesteld<T>(belofte: Promise<T>): Promise<T> {
  belofte.catch(() => {});
  return belofte;
}

type Kaart = {
  /** The card's title while it loads or has failed; the filled card brings its own. */
  titel?: string;
  kopniveau?: 2 | 3;
};

/** A card that is loading: also the shell's first-load fallback. */
export function LaadKaart({ titel, kopniveau }: Kaart) {
  return (
    <ContentCard titel={titel} kopniveau={kopniveau}>
      <LoadState tekst={GEGEVENS_LADEN} />
    </ContentCard>
  );
}

type Props<T> = Kaart & {
  /** A promise from the page's loader (or, once known, the value itself). */
  gegevens: Promise<T> | T;
  /** The card or cards, from the data. */
  children: (data: T) => ReactNode;
};

// An id per promise, for the boundary's key. A plain value needs no new boundary.
const ids = new WeakMap<object, number>();
let volgende = 0;
function sleutelVan(gegevens: unknown): string {
  if (!(gegevens instanceof Promise)) return 'waarde';
  let id = ids.get(gegevens);
  if (id === undefined) {
    volgende += 1;
    id = volgende;
    ids.set(gegevens, id);
  }
  return `belofte-${id}`;
}

type Herstel = { kaart: RefObject<HTMLDivElement | null>; bezig: MutableRefObject<boolean> };

// After `Probeer opnieuw`: focus to `doel` when given (the restored content), otherwise to the
// first heading of what is now in the card's place, or to the card itself without one (the
// outer wrapper has no box, so it cannot take focus). It takes focus from script only
// (tabIndex -1), so it is no extra Tab stop. `klaar` ends the retry once the data or a new error
// is shown.
function FocusNaHerstel({
  kaart,
  bezig,
  klaar,
  doel,
}: Herstel & { klaar: boolean; doel?: RefObject<HTMLElement | null> }) {
  useEffect(() => {
    if (!bezig.current || !kaart.current) return;
    const element =
      doel?.current ??
      kaart.current.querySelector<HTMLElement>('h2, h3') ??
      (kaart.current.firstElementChild as HTMLElement | null);
    if (!element) return;
    if (!element.hasAttribute('tabindex')) element.tabIndex = -1;
    element.focus();
    if (klaar) bezig.current = false;
  }, [kaart, bezig, klaar, doel]);
  return null;
}

// The data's card(s), in a wrapper that can take focus from script after `Probeer opnieuw`: focus
// lands before the first line of the content, whatever card comes first and whether or not it has
// a heading. The wrapper lays the cards out as the content column does (its SCSS), has no role and
// is no Tab stop.
function Gevuld({ herstel, children }: { herstel: Herstel; children: ReactNode }) {
  const inhoud = useRef<HTMLDivElement>(null);
  return (
    <div ref={inhoud} tabIndex={-1} className={styles.inhoud}>
      {children}
      <FocusNaHerstel {...herstel} doel={inhoud} klaar />
    </div>
  );
}

function KaartFout({ titel, kopniveau, opOpnieuw }: Kaart & { opOpnieuw: () => void }) {
  const tekst = voorDeBurger(useAsyncError());
  return (
    <ContentCard titel={titel} kopniveau={kopniveau}>
      <ErrorState
        titel={tekst.titel}
        burgerActie={tekst.burgerActie}
        opnieuwTekst={OPNIEUW}
        onOpnieuw={opOpnieuw}
      />
    </ContentCard>
  );
}

export function KaartMetGegevens<T>({ gegevens, titel, kopniveau, children }: Props<T>) {
  const revalidator = useRevalidator();
  const kaart = useRef<HTMLDivElement>(null);
  const bezig = useRef(false);
  const herstel = { kaart, bezig };

  const opnieuw = () => {
    bezig.current = true;
    void revalidator.revalidate();
  };

  return (
    <div ref={kaart} className={styles.kaart}>
      <Suspense
        key={sleutelVan(gegevens)}
        fallback={
          <>
            <LaadKaart titel={titel} kopniveau={kopniveau} />
            <FocusNaHerstel {...herstel} klaar={false} />
          </>
        }
      >
        <Await
          resolve={gegevens}
          errorElement={
            <>
              <KaartFout titel={titel} kopniveau={kopniveau} opOpnieuw={opnieuw} />
              <FocusNaHerstel {...herstel} klaar />
            </>
          }
        >
          {(data: T) => <Gevuld herstel={herstel}>{children(data)}</Gevuld>}
        </Await>
      </Suspense>
    </div>
  );
}
