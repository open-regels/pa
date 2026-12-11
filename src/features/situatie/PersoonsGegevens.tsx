// Screen 1b's data card: the person data the calculation depends on, each value with where it
// comes from, as the API delivered it. Presentation only: dates and the country are formatted
// with Intl, a yes or no answer reads as the page's `ja` or `nee`; nothing is derived. Every row
// stays; a value the source did not deliver reads as the page's `nietBekend` text, without a
// source line (owner's decision of 11 December 2026, Task 25). The texts are the page's, as props.
import { LuxParagraph } from '@lux-design-system/components-react';

import type { Gegeven, Persoon } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { type DataItem, DataList } from '../../components/DataList';
import { formatDatum, formatLand } from '../../lib/format';

export type PersoonsGegevensTeksten = {
  geboortedatum: string;
  aow: string;
  fiscalePartner: string;
  woonland: string;
  /** A yes or no answer (the fiscal partner row). */
  ja: string;
  nee: string;
  /** The value of a row the source did not deliver. */
  nietBekend: string;
  /** The AOW row's value, from its start date in words. */
  aowSinds: (datum: string) => string;
  /** The line under a value: its source and peildatum (in words). */
  bron: (bron: string, peildatum: string) => string;
  /** The paragraph under the list. */
  contact: string;
};

type Waarde = Gegeven['waarde'];

// The contract types each value as a string, number or boolean; a value of another type than its
// row expects is shown as it came.
const alsDatum = (waarde: Waarde) =>
  typeof waarde === 'string' ? formatDatum(waarde) : String(waarde);
const alsLand = (waarde: Waarde) =>
  typeof waarde === 'string' ? formatLand(waarde) : String(waarde);

function rij(
  label: string,
  gegeven: Gegeven | undefined,
  opmaak: (waarde: Waarde) => string,
  tekst: PersoonsGegevensTeksten
): DataItem {
  if (gegeven === undefined) return { label, waarde: tekst.nietBekend };
  return {
    label,
    waarde: opmaak(gegeven.waarde),
    toelichting: tekst.bron(gegeven.bron, formatDatum(gegeven.peildatum)),
  };
}

type Props = { persoon: Persoon; tekst: PersoonsGegevensTeksten };

export function PersoonsGegevens({ persoon, tekst }: Props) {
  const items = [
    rij(tekst.geboortedatum, persoon.geboortedatum, alsDatum, tekst),
    rij(tekst.aow, persoon.aowIngangsdatum, (waarde) => tekst.aowSinds(alsDatum(waarde)), tekst),
    rij(
      tekst.fiscalePartner,
      persoon.fiscalePartner,
      (waarde) => (typeof waarde === 'boolean' ? (waarde ? tekst.ja : tekst.nee) : String(waarde)),
      tekst
    ),
    rij(tekst.woonland, persoon.fiscaleWoonplaats, alsLand, tekst),
  ];
  return (
    <ContentCard>
      <DataList items={items} />
      <LuxParagraph>{tekst.contact}</LuxParagraph>
    </ContentCard>
  );
}
