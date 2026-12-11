// Screen 6b's table `Gebruikte bedragen en percentages`: every value of the parameter set the
// trace gives (`spoor.parameterset.waarden`), in the API's order: its name, its value in its unit
// (an amount in euros or a percentage, as the API sends it), its sources and its status. A source
// with a web address (`url`, checked as http(s) in src/api/schemas.ts) is an external link named by
// the source's title and marked as external (ExterneLink, as screen 8's); one without is its title
// as text. The value column is the only one right-aligned. The texts, including the status words,
// are the page's, as props.
import type { ParameterBron, ParameterWaarde } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { ExterneLink } from '../../components/ExterneLink';
import { Tabel } from '../../components/Tabel';
import { formatBedrag, formatProcent } from '../../lib/format';
import styles from './ParametersTabel.module.scss';

export type ParametersTabelTeksten = {
  caption: string;
  kolommen: [parameter: string, waarde: string, bron: string, status: string];
  /** `Uit het ontwerp`, `Te bevestigen`. */
  status: Record<ParameterWaarde['status'], string>;
};

/** How each unit the contract names is written. */
const IN_EENHEID: Record<ParameterWaarde['eenheid'], (waarde: number) => string> = {
  EURO: (waarde) => formatBedrag(waarde),
  PROCENT: formatProcent,
};

// The value column, by its index in `kolommen`.
const WAARDE = [1] as const;

function Bronnen({ bronnen }: { bronnen: ParameterBron[] }) {
  return (
    <ul className={styles.bronnen}>
      {bronnen.map((bron, index) => (
        <li key={`${index}-${bron.code}`}>
          {bron.url === undefined ? (
            bron.titel
          ) : (
            <ExterneLink href={bron.url}>{bron.titel}</ExterneLink>
          )}
        </li>
      ))}
    </ul>
  );
}

type Props = { waarden: ParameterWaarde[]; tekst: ParametersTabelTeksten };

export function ParametersTabel({ waarden, tekst }: Props) {
  const rijen = waarden.map((parameter) => ({
    sleutel: parameter.code,
    kop: parameter.naam,
    cellen: [
      IN_EENHEID[parameter.eenheid](parameter.waarde),
      <Bronnen key="bronnen" bronnen={parameter.bronnen} />,
      tekst.status[parameter.status],
    ],
  }));
  return (
    <ContentCard>
      <Tabel caption={tekst.caption} kolommen={tekst.kolommen} rijen={rijen} getallen={WAARDE} />
    </ContentCard>
  );
}
