// The text of every status label, one map for all pages (open point of the Part 5 final review,
// "one map of status label texts", settled before Task 26). The status itself is the API's; this
// is only how its code reads on a label, as the spec writes it ("Statuses and their effect",
// screens 2, 3, 5 and 7). StatusLabel picks the tone for the same code.
import type { LabelStatus } from '../components/StatusLabel';

export const STATUS_TEKST: Record<LabelStatus, string> = {
  BEREKEND: 'BEREKEND',
  INDICATIEF: 'INDICATIEF',
  NIET_BEREKENBAAR: 'NIET BEREKENBAAR',
  ACTUEEL: 'ACTUEEL',
  ONVOLLEDIG: 'ONVOLLEDIG',
  DOOR_U_OPGEGEVEN: 'DOOR U OPGEGEVEN',
  JA: 'JA',
  NEE: 'NEE',
  ONBEKEND: 'ONBEKEND',
  REFERENTIE: 'REFERENTIE',
  SIMULATIE: 'SIMULATIE',
  AANVULLEN: 'AANVULLEN',
};
