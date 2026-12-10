// A status as a small rounded tag (`ACTUEEL`, `AANVULLEN`, `JA`, `INDICATIEF` …). The page
// passes the status code the API decided and its text; the tone for each code is fixed here, in
// one map, so every page shows the same status in the same colour and no page chooses one. The
// colour only supports the text, so nothing depends on colour alone (spec, "Shared patterns").
// Every tone's text and background meet 4.5:1 (StatusLabel.contrast.test.ts checks it from the
// LUX token values).
import type { Bron, LhkStatus, Scenario, Status } from '../api/schemas';
import styles from './StatusLabel.module.scss';

export const TONEN = ['info', 'succes', 'waarschuwing', 'fout', 'neutraal'] as const;
export type Toon = (typeof TONEN)[number];

/**
 * Every code a page shows as a label: the contract's enums for the forecast status (F12), the
 * validation status of a source, the loonheffingskorting status and the kind of scenario, and
 * `AANVULLEN`, screen 2's own label for the card that adds a source. A new enum value in the
 * contract fails the type check until it has a tone here.
 */
export type LabelStatus =
  Status['code'] | Bron['validatiestatus'] | LhkStatus | Scenario['soort'] | 'AANVULLEN';

const TOON: Record<LabelStatus, Toon> = {
  BEREKEND: 'succes',
  INDICATIEF: 'waarschuwing',
  NIET_BEREKENBAAR: 'fout',
  ACTUEEL: 'succes',
  ONVOLLEDIG: 'waarschuwing',
  DOOR_U_OPGEGEVEN: 'info',
  JA: 'info',
  NEE: 'neutraal',
  ONBEKEND: 'waarschuwing',
  REFERENTIE: 'neutraal',
  SIMULATIE: 'info',
  AANVULLEN: 'waarschuwing',
};

export const toonVan = (status: LabelStatus): Toon => TOON[status];

type Props = { status: LabelStatus; tekst: string };

export function StatusLabel({ status, tekst }: Props) {
  return <span className={`${styles.label} ${styles[TOON[status]]}`}>{tekst}</span>;
}
