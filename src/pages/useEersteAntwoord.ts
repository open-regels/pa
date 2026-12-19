import { useEffect, useState } from 'react';

/**
 * The first answer of this visit that arrived, for a page's frame: it stays while a new choice in
 * the address loads. Until one has arrived (still loading, or failed and tried again) it is the
 * current one.
 */
export function useEersteAntwoord<T>(gegevens: Promise<T> | T): Promise<T> | T {
  const [eerste, setEerste] = useState<{ gegevens: Promise<T> | T }>();
  useEffect(() => {
    if (eerste) return;
    let actief = true;
    Promise.resolve(gegevens).then(
      () => {
        if (actief) setEerste({ gegevens });
      },
      () => {}
    );
    return () => {
      actief = false;
    };
  }, [eerste, gegevens]);
  return eerste ? eerste.gegevens : gegevens;
}
