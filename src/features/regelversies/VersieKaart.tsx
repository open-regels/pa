// Screen 6c's card for one published version of the rules: its number, date and what changed, as
// the API gives them, and for a version that is not the current one the form that compares with it.
// The texts are the page's, as props.
import { LuxButton, LuxParagraph } from '@lux-design-system/components-react';
import { useId } from 'react';
import { Form } from 'react-router';

import type { Regelversie } from '../../api/schemas';
import { ContentCard } from '../../components/ContentCard';
import { formatDatum } from '../../lib/format';

export type VersieKaartTeksten = {
  titel: (nummer: string, huidig: boolean) => string;
  fictief: string;
  gepubliceerd: (datum: string) => string;
  vergelijk: string;
};

type Props = {
  versie: Regelversie;
  /** The form's address, and the name its number gets there. */
  pad: string;
  veld: string;
  tekst: VersieKaartTeksten;
};

export function VersieKaart({ versie, pad, veld, tekst }: Props) {
  const kopId = useId();
  return (
    <ContentCard titel={tekst.titel(versie.nummer, versie.huidig)} kopId={kopId}>
      {versie.fictief && (
        <LuxParagraph>
          <strong>{tekst.fictief}</strong>
        </LuxParagraph>
      )}
      <LuxParagraph>{tekst.gepubliceerd(formatDatum(versie.gepubliceerdOp))}</LuxParagraph>
      {versie.wijziging && <LuxParagraph>{versie.wijziging}</LuxParagraph>}
      {!versie.huidig && (
        <Form method="get" action={pad}>
          <input type="hidden" name={veld} value={versie.nummer} />
          <LuxButton type="submit" appearance="secondary-action-button" aria-describedby={kopId}>
            {tekst.vergelijk}
          </LuxButton>
        </Form>
      )}
    </ContentCard>
  );
}
