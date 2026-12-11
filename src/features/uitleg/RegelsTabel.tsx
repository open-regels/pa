// Screen 6b's table `Toegepaste regels`: one row per rule the trace gives (`tussenresultaten`), in
// the API's order: the rule's code, what it does, its outcome as text and its legal basis, all the
// API's. Under NIET_BEREKENBAAR the API leaves out the rules that produce amounts (F04 to F10), so
// the table shows no calculated amount; the page leaves out nothing itself. The texts are the
// page's, as props.
import type { Tussenresultaat } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { Tabel } from '../../components/Tabel';

export type RegelsTabelTeksten = {
  caption: string;
  kolommen: [regel: string, watDeRegelDoet: string, uitkomst: string, grondslag: string];
};

type Props = { regels: Tussenresultaat[]; tekst: RegelsTabelTeksten };

export function RegelsTabel({ regels, tekst }: Props) {
  const rijen = regels.map((regel, index) => ({
    sleutel: `${index}-${regel.regel}`,
    kop: regel.regel,
    cellen: [regel.omschrijving, regel.uitkomstTekst, regel.grondslag],
  }));
  return (
    <ContentCard>
      <Tabel caption={tekst.caption} kolommen={tekst.kolommen} rijen={rijen} />
    </ContentCard>
  );
}
