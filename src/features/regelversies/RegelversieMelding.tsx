// The notice with amounts that must not be used: those of a fictional version of the rules, or of
// a version that is no longer the current one. Both facts are the API's (`spoor.regelversie`).
// With the current version there is nothing to say, so nothing shows.
import { LuxParagraph } from '@lux-design-system/components-react';

import type { Spoor } from '../../api/schemas';
import { Melding } from '../../components/Melding';

export function RegelversieMelding({ regelversie }: { regelversie: Spoor['regelversie'] }) {
  const { nummer, huidig, fictief } = regelversie;
  if (huidig && !fictief) return null;
  return (
    <Melding type="waarschuwing">
      <LuxParagraph>
        {fictief
          ? `Versie ${nummer} is een fictief voorbeeld. Deze regels hebben nooit gegolden. Gebruik deze bedragen niet.`
          : `De bedragen van versie ${nummer} gelden niet meer. Gebruik ze niet.`}
      </LuxParagraph>
    </Melding>
  );
}
