// Rule F11 on screens 3 and 5, in the API's words. When the decision gives the signal
// (`meervoudigeLoonheffingskorting: true`), its text and the sentence about a payer whose status
// is unknown (`aanvulling`) show as a warning, the wireframe's "Aandachtspunt". Any other text the
// API sends (the fallback when the rule engine is unavailable) shows as a plain line. Without a
// text nothing shows. The page never counts statuses or decides the signal.
import { LuxParagraph } from '@lux-design-system/components-react';

import type { Signaal } from '../../api/schemas';
import { Melding } from '../../components/Melding';

export function LhkSignaal({ signaal }: { signaal: Signaal }) {
  if (signaal.tekst === undefined) return null;
  if (signaal.meervoudigeLoonheffingskorting !== true) {
    return <LuxParagraph>{signaal.tekst}</LuxParagraph>;
  }
  return (
    <Melding type="waarschuwing">
      <LuxParagraph>{signaal.tekst}</LuxParagraph>
      {signaal.aanvulling !== undefined && <LuxParagraph>{signaal.aanvulling}</LuxParagraph>}
    </Melding>
  );
}
