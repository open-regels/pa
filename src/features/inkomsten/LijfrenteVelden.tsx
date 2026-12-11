// The fields of screen 2b's form: the fixed kind of income, the payer's name, the four amounts
// and the loonheffingskorting question. The labels and options are the page's, as props; the
// error messages are the API's, per field, after a refused submit. The amounts are text fields
// with the decimal keyboard: what is typed goes to the API as typed (the API reads it).
import { type Keuze, Keuzerondjes } from '../../components/Keuzerondjes';
import { DataList } from '../../components/DataList';
import { Tekstveld } from '../../components/Tekstveld';

export type LijfrenteVeld = {
  /** The form field's name, as the API's `veld`. */
  naam: string;
  /** The field's id, the target of its link in the error summary. */
  id: string;
  label: string;
  bedrag?: boolean;
};

export type LijfrenteVeldenTeksten = {
  soort: { label: string; waarde: string };
  velden: LijfrenteVeld[];
  keuze: { naam: string; id: string; legenda: string; keuzes: Keuze[] };
};

type Props = {
  tekst: LijfrenteVeldenTeksten;
  /** The API's message per field name, after a refused submit. */
  foutmelding: (veld: string) => string | undefined;
};

export function LijfrenteVelden({ tekst, foutmelding }: Props) {
  return (
    <>
      <DataList items={[tekst.soort]} />
      {tekst.velden.map((veld) => (
        <Tekstveld
          key={veld.naam}
          id={veld.id}
          naam={veld.naam}
          label={veld.label}
          decimaal={veld.bedrag}
          foutmelding={foutmelding(veld.naam)}
        />
      ))}
      <Keuzerondjes
        id={tekst.keuze.id}
        naam={tekst.keuze.naam}
        legenda={tekst.keuze.legenda}
        keuzes={tekst.keuze.keuzes}
        foutmelding={foutmelding(tekst.keuze.naam)}
      />
    </>
  );
}
