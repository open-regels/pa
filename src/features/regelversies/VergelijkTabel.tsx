// Screen 6c's comparison: the API's breakdown of the balance with the current version of the rules
// next to the same breakdown with another one, row by row, the balance as the total row. Every
// amount is the API's; no difference is calculated. A missing amount reads as the page's text for
// it, never 0. The texts are the page's, as props.
import type { OpbouwRegel } from '../../api/schemas';
import { type Rij, Tabel } from '../../components/Tabel';
import { formatBedrag } from '../../lib/format';

export type VergelijkTabelTeksten = {
  caption: string;
  onderdeel: string;
  huidig: (nummer: string) => string;
  gekozen: (nummer: string) => string;
  nietBekend: string;
};

type Versie = { nummer: string; opbouw: OpbouwRegel[] };
type Props = { huidig: Versie; gekozen: Versie; tekst: VergelijkTabelTeksten };

export function VergelijkTabel({ huidig, gekozen, tekst }: Props) {
  const bedrag = (regel?: OpbouwRegel) =>
    regel === undefined || regel.bedrag === null
      ? tekst.nietBekend
      : formatBedrag(regel.bedrag, { centen: true });
  const rij = (regel: OpbouwRegel): Rij => ({
    sleutel: regel.code,
    kop: regel.label,
    cellen: [bedrag(regel), bedrag(gekozen.opbouw.find(({ code }) => code === regel.code))],
  });
  const saldo = huidig.opbouw.find((regel) => regel.code === 'SALDO');
  return (
    <Tabel
      caption={tekst.caption}
      kolommen={[tekst.onderdeel, tekst.huidig(huidig.nummer), tekst.gekozen(gekozen.nummer)]}
      rijen={huidig.opbouw.filter((regel) => regel.code !== 'SALDO').map(rij)}
      totaal={saldo && rij(saldo)}
      getallen
    />
  );
}
