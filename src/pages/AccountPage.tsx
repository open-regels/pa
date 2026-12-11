// Mijn account (`/account`): there is no login in the sandbox, so the page explains what the
// sandbox is and keeps (spec, "The shell").
import { LuxParagraph } from '@lux-design-system/components-react';

import { ContentCard } from '../components/ContentCard';
import { PageTitle } from '../components/PageTitle';

export function AccountPage() {
  return (
    <>
      <PageTitle titel="Mijn account" />
      <ContentCard>
        <LuxParagraph>
          In deze proefversie logt u niet in. U ziet de gegevens van een voorbeeldpersoon, niet uw
          eigen gegevens. Wat u invult, bewaren we alleen zolang dit tabblad open is. Met Opnieuw
          beginnen wist u alles wat u hebt ingevuld.
        </LuxParagraph>
      </ContentCard>
    </>
  );
}
