// Screen 6b's data list `Berekening`: which calculation this is. The id, the tax year, the status,
// the decision and its version, and the parameter set with whether it is confirmed are the
// trace's (`spoor`); the labels and the wording around the values are the page's, as props.
import type { Spoor } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { DataList } from '../../components/DataList';
import { StatusLabel } from '../../components/StatusLabel';
import { formatGetal } from '../../lib/format';

export type BerekeningTeksten = {
  titel: string;
  kenmerk: string;
  belastingjaar: string;
  status: string;
  /** The status code's label text (one map for all pages). */
  statusTekst: (code: Spoor['status']['code']) => string;
  rekenregels: string;
  /** `Versie 2026.2 (pa_prognose_2026)`, by the published number. */
  regelversie: (beslissing: string, nummer: string) => string;
  parameters: string;
  /** `2026.2 — nog niet bevestigd door de Belastingdienst`, from the API's `bevestigd`. */
  parameterset: (id: string, bevestigd: boolean) => string;
};

export function Berekening({ spoor, tekst }: { spoor: Spoor; tekst: BerekeningTeksten }) {
  const { regelversie, parameterset, status } = spoor;
  return (
    <ContentCard titel={tekst.titel}>
      <DataList
        items={[
          { label: tekst.kenmerk, waarde: spoor.berekeningId },
          { label: tekst.belastingjaar, waarde: formatGetal(spoor.belastingjaar) },
          {
            label: tekst.status,
            waarde: <StatusLabel status={status.code} tekst={tekst.statusTekst(status.code)} />,
          },
          {
            label: tekst.rekenregels,
            waarde: tekst.regelversie(regelversie.beslissing, regelversie.nummer),
          },
          {
            label: tekst.parameters,
            waarde: tekst.parameterset(parameterset.id, parameterset.bevestigd),
          },
        ]}
      />
    </ContentCard>
  );
}
