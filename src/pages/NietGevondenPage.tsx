// An unknown route (spec, "Shared states"): H1 `Deze pagina bestaat niet` and `Naar het begin ›`.
import { LuxParagraph } from '@lux-design-system/components-react';

import { ContentCard } from '../components/ContentCard';
import { ChevronRechts } from '../components/icons';
import { LinkNaar } from '../components/LinkNaar';
import { PageTitle } from '../components/PageTitle';

export function NietGevondenPage() {
  return (
    <>
      <PageTitle titel="Deze pagina bestaat niet" />
      <ContentCard>
        <LuxParagraph>
          <LinkNaar naar="/" icon={<ChevronRechts />} iconPosition="end">
            Naar het begin
          </LinkNaar>
        </LuxParagraph>
      </ContentCard>
    </>
  );
}
